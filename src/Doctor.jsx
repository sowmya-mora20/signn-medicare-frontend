// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { useState, useEffect, useMemo, useRef } from "react";
import { listenQueue, updateQueueStatus, updateAppointmentStatus, savePrescription, listenDoctorHistory, listenMedicines } from "./firebase";
import {
  VoiceRecorder,
  transcribeWithSarvam,
  extractMedicinesFromCatalog,
  extractMedicines,
  extractInstructionSlots,
  normalizeTranscriptWithCatalog,
  generatePrescriptionText,
  downloadEPrescriptionPdf,
} from "./sarvam";
import { useAuth } from "./useAuth";
import { getGuidelineCases } from "./guidelinesData";

function Badge({ status }) {
  const map = {
    "Completed":       { bg:"#eaf3de", color:"#3b6d11" },
    "Waiting":         { bg:"#faeeda", color:"#854f0b" },
    "In Consultation": { bg:"#e6f1fb", color:"#185fa5" },
    "Next Up":         { bg:"#e1f5ee", color:"#0f6e56" },
  };
  const s = map[status] || { bg:"#f1efe8", color:"#5f5e5a" };
  return <span style={{...s, padding:"3px 9px", borderRadius:20, fontSize:11, fontWeight:500}}>{status}</span>;
}

const GUIDELINE_CASES = getGuidelineCases();
const CASE_FREQ_TO_UI = {
  "1-0-0": "OD",
  "0-0-1": "OD",
  "0-1-0": "OD",
  "1-0-1": "BD",
  "1-1-0": "BD",
  "0-1-1": "BD",
  "1-1-1": "TID",
  "4 times": "QID",
  "3 times": "TID",
  "2 times": "BD",
  "SOS": "SOS",
};

function normalizeText(text) {
  return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function mapCaseFrequency(value) {
  const key = String(value || "").trim();
  return CASE_FREQ_TO_UI[key] || "OD";
}

// â”€â”€â”€ DOCTOR DASHBOARD â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function DoctorDashboard() {
  const { profile } = useAuth();
  const [queue, setQueue] = useState([]);

  useEffect(() => {
    const unsub = listenQueue(setQueue);
    return unsub;
  }, []);

  const completed   = queue.filter(q=>q.status==="Completed").length;
  const active      = queue.find(q=>q.status==="In Consultation");
  const nextUp      = queue.find(q=>q.status==="Waiting");

  return (
    <div>
      <div style={grid4}>
        <MetricCard label="Assigned Today" value={queue.length} sub="Total patients" />
        <MetricCard label="Completed"      value={completed}   sub="Consultations"  />
        <MetricCard label="Active Now"     value={active?.patientName || "None"} sub="In consultation" valueSize={15} />
        <MetricCard label="Next Patient"   value={nextUp?.patientName || "-"} sub={nextUp ? `Queue #${nextUp.queueNumber}` : "Queue empty"} valueSize={15} />
      </div>
      {nextUp && (
        <div style={{background:"#e1f5ee", border:"0.5px solid #9fe1cb", borderRadius:12, padding:16, marginBottom:12}}>
          <div style={{fontSize:12, color:"#0f6e56", marginBottom:8, fontWeight:500}}>Next patient incoming</div>
          <div style={{display:"flex", alignItems:"center", gap:12}}>
            <Avatar name={nextUp.patientName} />
            <div style={{flex:1}}>
              <div style={{fontSize:14, fontWeight:500}}>{nextUp.patientName}</div>
              <div style={{fontSize:12, color:"#666"}}>{nextUp.apptId} | {nextUp.slot}</div>
              {nextUp.complaint && <div style={{fontSize:12, color:"#888", marginTop:3}}>{nextUp.complaint}</div>}
            </div>
          </div>
        </div>
      )}
      <Card title={`Today's Queue - ${queue.length} patients`}>
        {queue.map((q,i) => (
          <div key={q.id} style={{display:"flex", alignItems:"center", gap:10, padding:"9px 0", borderBottom:"0.5px solid #f0efe8"}}>
            <div style={{width:28,height:28,borderRadius:"50%",background:"#e6f1fb",color:"#185fa5",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:500,flexShrink:0}}>{q.queueNumber}</div>
            <div style={{flex:1}}>
              <div style={{fontSize:13, fontWeight:500}}>{q.patientName}</div>
              <div style={{fontSize:11, color:"#888"}}>{q.slot} | {q.complaint}</div>
            </div>
            <Badge status={q.status} />
          </div>
        ))}
        {queue.length === 0 && <Empty>No patients in queue today</Empty>}
      </Card>
    </div>
  );
}

// â”€â”€â”€ DOCTOR QUEUE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function DoctorQueue({ onConsult, toast }) {
  const [queue, setQueue] = useState([]);

  useEffect(() => {
    const unsub = listenQueue(setQueue);
    return unsub;
  }, []);

  return (
    <Card title="My Patient Queue">
      <div style={{overflowX:"auto"}}>
        <table style={tableStyle}>
          <thead><tr>{["#","Patient","Appt ID","Slot","Complaint","Status","Action"].map(h=><Th key={h}>{h}</Th>)}</tr></thead>
          <tbody>
            {queue.map(q => (
              <tr key={q.id} style={q.status==="In Consultation"?{background:"#f0f8ff"}:{}}>
                <Td>{q.queueNumber}</Td>
                <Td style={{fontWeight:500}}>{q.patientName}</Td>
                <Td><code style={codeStyle}>{q.apptId}</code></Td>
                <Td>{q.slot}</Td>
                <Td style={{maxWidth:140, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap"}}>{q.complaint}</Td>
                <Td><Badge status={q.status} /></Td>
                <Td>
                  {q.status === "Waiting" && (
                    <button style={btnPrimary} onClick={() => {
                      updateQueueStatus(q.id, "In Consultation");
                      onConsult(q);
                    }}>Consult</button>
                  )}
                  {q.status === "In Consultation" && (
                    <button style={btnPrimary} onClick={() => onConsult(q)}>Resume</button>
                  )}
                </Td>
              </tr>
            ))}
            {queue.length === 0 && <tr><Td colSpan={7}><Empty>No patients assigned today</Empty></Td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// â”€â”€â”€ CONSULTATION + SARVAM VOICE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function DoctorConsult({ queueItem, toast, onComplete }) {
  const { profile } = useAuth();
  const [transcript, setTranscript]   = useState("");
  const [matchTranscript, setMatchTranscript] = useState("");
  const [medicines, setMedicines]     = useState([]);
  const [notes, setNotes]             = useState("");
  const [labRef, setLabRef]           = useState("None");
  const [pharmaRef, setPharmaRef]     = useState("None");
  const [recording, setRecording]     = useState(false);
  const [processing, setProcessing]   = useState(false);
  const [saving, setSaving]           = useState(false);
  const [medicineCatalog, setMedicineCatalog] = useState([]);
  const chunkLocalRef = useRef([]);
  const chunkMatchRef = useRef([]);
  const recorderRef = useRef(null);

  useEffect(() => {
    const unsub = listenMedicines(setMedicineCatalog);
    return unsub;
  }, []);

  function extractFromTexts(localText, matchText) {
    if (!localText || medicineCatalog.length === 0) return [];
    const englishForMatch = normalizeTranscriptWithCatalog(matchText || localText, medicineCatalog);
    const localForMatch = normalizeTranscriptWithCatalog(localText, medicineCatalog);
    const englishMeds = extractMedicinesFromCatalog(englishForMatch, medicineCatalog);
    const localMeds = extractMedicinesFromCatalog(localForMatch, medicineCatalog);
    const fallbackMeds = extractMedicines(localText);
    const meds = englishMeds.length > 0 ? englishMeds : (localMeds.length > 0 ? localMeds : fallbackMeds);
    const localSlots = extractInstructionSlots(localText);
    return meds.map((m, i) => ({
      ...m,
      instructionLocal: localSlots[i]?.instructionLocal || m.instructionLocal || "",
      frequency: localSlots[i]?.frequency || m.frequency,
      duration: localSlots[i]?.duration || m.duration,
      timing: localSlots[i]?.timing || m.timing,
    }));
  }

  function buildMixedTranscript(localText, mergedMeds) {
    const slots = extractInstructionSlots(localText);
    if (!Array.isArray(mergedMeds) || mergedMeds.length === 0) return localText;
    const lines = mergedMeds.map((m, i) => {
      const inst = String(slots[i]?.instructionLocal || m?.instructionLocal || "").trim();
      const med = String(m?.name || "").trim();
      if (!med) return "";
      return inst ? `${med} ${inst}` : med;
    }).filter(Boolean);
    return lines.length > 0 ? `${lines.join(". ")}.` : localText;
  }

  useEffect(() => {
    if (!transcript || medicineCatalog.length === 0) return;
    setMedicines(extractFromTexts(transcript, matchTranscript));
  }, [medicineCatalog, transcript, matchTranscript]);

  const suggestedCases = useMemo(() => {
    const complaint = normalizeText(queueItem?.complaint);
    if (!complaint) return GUIDELINE_CASES.slice(0, 4);
    const ranked = GUIDELINE_CASES
      .map((item) => {
        const caseName = normalizeText(item?.case);
        const score =
          (caseName && complaint.includes(caseName) ? 3 : 0) +
          (caseName && caseName.includes(complaint) ? 2 : 0) +
          (caseName && complaint.split(" ").some((w) => w.length > 3 && caseName.includes(w)) ? 1 : 0);
        return { item, score };
      })
      .sort((a, b) => b.score - a.score)
      .filter((x) => x.score > 0)
      .map((x) => x.item);
    return (ranked.length ? ranked : GUIDELINE_CASES).slice(0, 4);
  }, [queueItem?.complaint]);

  if (!queueItem) {
    return (
      <div style={{textAlign:"center", padding:"40px 20px", color:"#aaa"}}>
        <div style={{fontSize:32, marginBottom:12}}>MD</div>
        <div style={{fontSize:14}}>No active consultation</div>
        <div style={{fontSize:12, marginTop:4}}>Select a patient from My Queue to begin</div>
      </div>
    );
  }

  async function startRecording() {
    try {
      recorderRef.current = new VoiceRecorder();
      chunkLocalRef.current = [];
      chunkMatchRef.current = [];
      await recorderRef.current.start({
        chunkMs: 20000,
        onChunk: async (chunkBlob) => {
          const [localText, englishText] = await Promise.all([
            transcribeWithSarvam(chunkBlob, null),
            transcribeWithSarvam(chunkBlob, "English"),
          ]);
          const local = String(localText || "").trim();
          const match = String(englishText || localText || "").trim();
          if (!local && !match) return;

          if (local) chunkLocalRef.current.push(local);
          if (match) chunkMatchRef.current.push(match);
        },
      });
      setRecording(true);
      setTranscript("");
      setMatchTranscript("");
      setMedicines([]);
      toast("Recording started. Results will be generated after you stop.");
    } catch(err) {
      toast("Microphone error: " + err.message);
    }
  }

  async function stopRecording() {
    if (!recorderRef.current) return;
    setRecording(false);
    setProcessing(true);
    toast("Finalizing transcript and medicines...");
    try {
      const blob = await recorderRef.current.stop();
      let chunkLocal = chunkLocalRef.current.join(". ").trim();
      let chunkEnglish = chunkMatchRef.current.join(". ").trim();

      // Optional full-pass retry: if it succeeds, keep whichever yields better extraction.
      let fullLocal = "";
      let fullEnglish = "";
      try {
        const [l, e] = await Promise.all([
          transcribeWithSarvam(blob, null),
          transcribeWithSarvam(blob, "English"),
        ]);
        fullLocal = String(l || "").trim();
        fullEnglish = String(e || "").trim();
      } catch {
        // Full-blob STT can fail on long audio; chunked path remains the reliable source.
      }

      if (!chunkLocal && !chunkEnglish && (fullLocal || fullEnglish)) {
        chunkLocal = fullLocal || fullEnglish;
        chunkEnglish = fullEnglish || fullLocal;
      }

      let text = chunkLocal || chunkEnglish;
      let englishText = chunkEnglish || chunkLocal;

      if (medicineCatalog && medicineCatalog.length > 0 && (fullLocal || fullEnglish)) {
        const chunkMeds = extractFromTexts(chunkLocal || chunkEnglish, chunkEnglish || chunkLocal);
        const fullMeds = extractFromTexts(fullLocal || fullEnglish, fullEnglish || fullLocal);
        if (fullMeds.length > chunkMeds.length) {
          text = fullLocal || fullEnglish;
          englishText = fullEnglish || fullLocal;
        }
      }

      if (!medicineCatalog || medicineCatalog.length === 0) {
        setTranscript(text);
        setMatchTranscript(englishText || text);
        setMedicines([]);
        toast("Transcript ready, but medicine catalog is empty/unavailable.");
        return;
      }
      setMatchTranscript(englishText || text);
      const merged = extractFromTexts(text, englishText || text);
      setTranscript(buildMixedTranscript(text, merged));
      setMedicines(merged);
      toast(merged.length > 0 ? `Extracted ${merged.length} medicines` : "Transcript ready - no medicines auto-detected");
    } catch(err) {
      toast("Sarvam error: " + err.message + ". Check your API key in config.js");
    } finally {
      setProcessing(false);
    }
  }

  function removeMedicine(idx) {
    setMedicines(m => m.filter((_,i)=>i!==idx));
  }

  function editMedicine(idx, field, value) {
    setMedicines(m => m.map((med,i) => i===idx ? {...med,[field]:value} : med));
  }

  function applyGuidelineCase(entry) {
    const extraction = entry?.extraction || {};
    const med = (extraction.med || "").trim();
    if (!med) return;

    const dose = (extraction.dose || "").trim();
    const name = dose && !med.toLowerCase().includes(dose.toLowerCase()) ? `${med} ${dose}` : med;
    const nextMedicine = {
      name,
      frequency: mapCaseFrequency(extraction.freq),
      duration: extraction.dur || "As advised",
      timing: extraction.inst || "As directed",
    };

    setMedicines((prev) => {
      const exists = prev.some((m) => String(m.name || "").toLowerCase() === name.toLowerCase());
      return exists ? prev : [...prev, nextMedicine];
    });
    toast(`Added from guideline case: ${entry.case}`);
  }

  async function handleComplete() {
    if (medicines.length === 0) return toast("Add at least one medicine before completing");
    setSaving(true);
    try {
      await savePrescription({
        apptId: queueItem.apptId,
        patientUid: queueItem.patientUid,
        patientName: queueItem.patientName,
        doctorId: profile?.uid || "dr",
        doctorName: profile?.name || "Doctor",
        transcript,
        medicines,
        notes,
        labRef,
        pharmaRef,
        language: "auto",
        fullText: generatePrescriptionText({ name:queueItem.patientName, uid:queueItem.patientUid }, medicines, profile?.name, notes),
      });

      try {
        await downloadEPrescriptionPdf({
          clinicName: profile?.clinicName || "SIGNN Smart Clinic",
          apptId: queueItem.apptId,
          patient: { name: queueItem.patientName, uid: queueItem.patientUid },
          doctorName: profile?.name || "Doctor",
          medicines,
          notes,
          language: "auto",
          transcript,
        });
      } catch (pdfErr) {
        console.error("PDF generation failed:", pdfErr);
        toast("Prescription saved, but PDF download failed.");
      }

      await updateAppointmentStatus(queueItem.apptId, "Completed", { mdReviewed: false });
      await updateQueueStatus(queueItem.id, "Completed");
      toast("Consultation completed! Prescription saved and PDF downloaded.");
      onComplete && onComplete();
    } catch(err) {
      toast("Save error: " + err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={grid2}>
      {/* Left â€” patient info + referrals */}
      <div>
        <Card title={
          <span>{queueItem.patientName} &nbsp;<code style={codeStyle}>{queueItem.apptId}</code></span>
        }>
          <div style={{background:"#f5f4f1", borderRadius:8, padding:12, marginBottom:12}}>
            <InfoRow label="Slot"      value={queueItem.slot} />
            <InfoRow label="Doctor"    value={queueItem.doctorName} />
            <InfoRow label="Complaint" value={queueItem.complaint || "-"} />
          </div>
          <FormField label="Clinical Notes"><textarea style={{...inputStyle, height:80, resize:"none"}} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Vitals, examination findings, observations..." /></FormField>
        </Card>

        <Card title="Referrals">
          <FormRow>
            <FormField label="Lab Tests">
              <select style={inputStyle} value={labRef} onChange={e=>setLabRef(e.target.value)}>
                {["None","CBC + Differential","Chest X-Ray","Sputum Culture","Blood Glucose","Thyroid (TSH)","Lipid Profile","Urine Routine","HbA1c","ECG"].map(o=><option key={o}>{o}</option>)}
              </select>
            </FormField>
            <FormField label="Pharmacy">
              <select style={inputStyle} value={pharmaRef} onChange={e=>setPharmaRef(e.target.value)}>
                {["None","Internal Pharmacy","External Pharmacy","Home Delivery"].map(o=><option key={o}>{o}</option>)}
              </select>
            </FormField>
          </FormRow>
        </Card>
      </div>

      {/* Right â€” Sarvam voice + prescription */}
      <div>
        <Card title="Voice Prescription - Sarvam AI">
          <div style={{marginBottom:12}}>
            <label style={labelStyle}>Language</label>
            <div style={{fontSize:12, color:"#666"}}>Auto detect (supports mixed Telugu/Hindi/English)</div>
          </div>

          {/* Recording controls */}
          <div style={{display:"flex", alignItems:"center", gap:14, marginBottom:14}}>
            <button
              style={{width:52, height:52, borderRadius:"50%", border:"none", cursor:"pointer",
                background: recording?"#E24B4A":"#fcebeb", color: recording?"#fff":"#E24B4A",
                fontSize:20, transition:"all 0.15s",
                animation: recording?"pulse 1s infinite":"none"}}
              onClick={recording ? stopRecording : startRecording}
              disabled={processing}>
              {recording ? "Stop" : "Rec"}
            </button>
            <div>
              <div style={{fontSize:13, fontWeight:500, color:"#1a1a1a"}}>
                {processing ? "Processing with Sarvam..." : recording ? "Recording... (tap to stop)" : "Tap to start recording"}
              </div>
              <div style={{fontSize:11, color:"#888"}}>
                {recording ? "Auto language detection enabled" : "Dictate the prescription in any language"}
              </div>
            </div>
          </div>

          {/* Transcript */}
          <div style={{background:"#f5f4f1", borderRadius:8, padding:12, minHeight:80, marginBottom:12}}>
            <div style={{fontSize:11, color:"#888", marginBottom:4}}>Transcript</div>
            <div style={{fontSize:13, color:"#1a1a1a", lineHeight:1.6}}>
              {processing ? <span style={{color:"#854f0b"}}>Analysing audio with Sarvam saaras:v3 model...</span>
                : transcript || <span style={{color:"#bbb"}}>Transcript will appear here after recording</span>}
            </div>
          </div>

          {/* Edit transcript manually */}
          {transcript && (
            <div style={{marginBottom:12}}>
              <FormField label="Edit transcript (optional)">
                <textarea style={{...inputStyle, height:60, resize:"none"}} value={transcript}
                  onChange={e=>{
                    const nextLocal = e.target.value;
                    const hasNonLatin = /[^\u0000-\u007F]/.test(nextLocal);
                    const nextMatch = hasNonLatin ? (matchTranscript || nextLocal) : nextLocal;
                    setMatchTranscript(nextMatch);
                    const merged = extractFromTexts(nextLocal, nextMatch);
                    setTranscript(buildMixedTranscript(nextLocal, merged));
                    setMedicines(merged);
                  }} />
              </FormField>
            </div>
          )}

          {/* Extracted medicines */}
          {medicines.length > 0 && (
            <div>
              <div style={{fontSize:12, fontWeight:500, color:"#666", marginBottom:8}}>
                Extracted Medicines
                <span style={{background:"#eaf3de", color:"#3b6d11", fontSize:11, padding:"2px 8px", borderRadius:20, marginLeft:8}}>{medicines.length} found</span>
              </div>
              {medicines.map((m,i) => (
                <div key={i} style={{display:"flex", gap:6, alignItems:"flex-start", marginBottom:6, background:"#fafaf8", padding:8, borderRadius:8, border:"0.5px solid #e8e7e0"}}>
                  <div style={{flex:1}}>
                    <input style={{...inputStyle, marginBottom:4, fontSize:12, fontWeight:500}} value={m.name} onChange={e=>editMedicine(i,"name",e.target.value)} />
                    <div style={{display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:4}}>
                      <select style={{...inputStyle, fontSize:11, padding:"4px 6px", marginBottom:0}} value={m.frequency} onChange={e=>editMedicine(i,"frequency",e.target.value)}>
                        {["OD","BD","TID","QID","Weekly","SOS"].map(f=><option key={f}>{f}</option>)}
                      </select>
                      <input style={{...inputStyle, fontSize:11, padding:"4px 6px", marginBottom:0}} value={m.duration} onChange={e=>editMedicine(i,"duration",e.target.value)} placeholder="Duration" />
                      <input style={{...inputStyle, fontSize:11, padding:"4px 6px", marginBottom:0}} value={m.timing} onChange={e=>editMedicine(i,"timing",e.target.value)} placeholder="Timing" />
                    </div>
                  </div>
                  <button style={{padding:"4px 8px", border:"none", background:"none", cursor:"pointer", color:"#E24B4A", fontSize:16, marginTop:2}} onClick={()=>removeMedicine(i)}>x</button>
                </div>
              ))}
            </div>
          )}

          {/* Guideline templates */}
          {suggestedCases.length > 0 && (
            <div style={{marginTop:8, marginBottom:12}}>
              <div style={{fontSize:12, fontWeight:500, color:"#666", marginBottom:8}}>
                Guideline Case Templates
              </div>
              <div style={{display:"flex", flexWrap:"wrap", gap:6}}>
                {suggestedCases.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    style={{...btnSm, marginBottom:0}}
                    onClick={() => applyGuidelineCase(item)}
                    title={item.en || item.case}
                  >
                    {item.case}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Add medicine manually */}
          <button style={{...btnSm, marginTop:8, marginBottom:16}} onClick={()=>setMedicines(m=>[...m,{name:"",frequency:"OD",duration:"5 days",timing:"After food"}])}>
            + Add medicine manually
          </button>

          <button style={btnPrimary} onClick={handleComplete} disabled={saving || medicines.length===0}>
            {saving ? "Saving to Firestore..." : "Mark as Completed & Save Prescription"}
          </button>
        </Card>
      </div>
    </div>
  );
}

// â”€â”€â”€ DOCTOR HISTORY â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function DoctorHistory() {
  const { profile } = useAuth();
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!profile) return;
    const unsub = listenDoctorHistory(profile.uid || "dr", setHistory);
    return unsub;
  }, [profile]);

  return (
    <Card title="My Prescription History">
      <div style={{overflowX:"auto"}}>
        <table style={tableStyle}>
          <thead><tr>{["Date","Patient","Appt","Language","Medicines","Action"].map(h=><Th key={h}>{h}</Th>)}</tr></thead>
          <tbody>
            {history.map(h => (
              <tr key={h.id}>
                <Td style={{fontSize:11, color:"#888"}}>{h.createdAt?.toDate ? h.createdAt.toDate().toLocaleDateString("en-IN") : "-"}</Td>
                <Td style={{fontWeight:500}}>{h.patientName}</Td>
                <Td><code style={codeStyle}>{h.apptId}</code></Td>
                <Td><span style={{background:"#e6f1fb",color:"#185fa5",padding:"2px 7px",borderRadius:20,fontSize:11}}>{h.language||"English"}</span></Td>
                <Td>{h.medicines?.map(m=>m.name).join(", ") || "-"}</Td>
                <Td><button style={btnSm} onClick={()=>alert(h.fullText || "No prescription text")}>View Rx</button></Td>
              </tr>
            ))}
            {history.length === 0 && <tr><Td colSpan={6}><Empty>No consultation history yet</Empty></Td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// â”€â”€â”€ REUSABLE â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function Card({ title, children }) {
  return (
    <div style={{background:"#fff",border:"0.5px solid #e8e7e0",borderRadius:12,padding:16,marginBottom:12}}>
      <div style={{fontSize:13,fontWeight:500,color:"#1a1a1a",marginBottom:14}}>{title}</div>
      {children}
    </div>
  );
}
function MetricCard({ label, value, sub, valueSize=22 }) {
  return <div style={{background:"#f5f4f1",borderRadius:10,padding:12}}><div style={{fontSize:11,color:"#888",marginBottom:4}}>{label}</div><div style={{fontSize:valueSize,fontWeight:500,color:"#1a1a1a"}}>{value}</div>{sub&&<div style={{fontSize:11,color:"#639922",marginTop:2}}>{sub}</div>}</div>;
}
function Avatar({ name }) {
  const initials=(name||"").split(" ").map(w=>w[0]).join("").toUpperCase().slice(0,2);
  return <div style={{width:36,height:36,borderRadius:"50%",background:"#e6f1fb",color:"#185fa5",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:500,flexShrink:0}}>{initials}</div>;
}
function InfoRow({ label, value }) {
  return <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:4}}><span style={{color:"#888"}}>{label}</span><span style={{color:"#1a1a1a",fontWeight:500}}>{value}</span></div>;
}
function FormRow({ children }) { return <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>{children}</div>; }
function FormField({ label, children }) { return <div style={{marginBottom:10}}><label style={labelStyle}>{label}</label>{children}</div>; }
function Th({ children }) { return <th style={{padding:"7px 10px",textAlign:"left",fontSize:11,fontWeight:500,color:"#888",borderBottom:"0.5px solid #e8e7e0"}}>{children}</th>; }
function Td({ children, colSpan, style }) { return <td colSpan={colSpan} style={{padding:"9px 10px",borderBottom:"0.5px solid #f0efe8",fontSize:13,...style}}>{children}</td>; }
function Empty({ children }) { return <div style={{fontSize:13,color:"#bbb",textAlign:"center",padding:"16px 0"}}>{children}</div>; }

const inputStyle = { width:"100%",padding:"8px 10px",border:"0.5px solid #d0cfc8",borderRadius:8,fontSize:13,color:"#1a1a1a",background:"#fff",outline:"none",marginBottom:10,boxSizing:"border-box" };
const labelStyle = { display:"block",fontSize:11,fontWeight:500,color:"#666",marginBottom:4 };
const btnPrimary = { width:"100%",padding:"10px",background:"#1a1a1a",color:"#fff",border:"none",borderRadius:8,fontSize:13,fontWeight:500,cursor:"pointer" };
const btnSm      = { padding:"5px 12px",border:"0.5px solid #d0cfc8",borderRadius:6,background:"transparent",fontSize:12,cursor:"pointer",color:"#444" };
const codeStyle  = { fontFamily:"monospace",fontSize:11,background:"#e6f1fb",color:"#185fa5",padding:"2px 7px",borderRadius:5 };
const tableStyle = { width:"100%",borderCollapse:"collapse",fontSize:13 };
const grid2      = { display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 };
const grid4      = { display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10,marginBottom:14 };


