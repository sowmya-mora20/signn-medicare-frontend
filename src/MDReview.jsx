// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { useState, useEffect } from "react";
import { listenPendingReviews, saveMDReview, updateAppointmentStatus, getPrescriptionByAppt } from "./firebase";
import { useAuth } from "./useAuth";

export function MDDashboard({ onReview }) {
  const [pending, setPending] = useState([]);

  useEffect(() => {
    const unsub = listenPendingReviews(setPending);
    return unsub;
  }, []);

  return (
    <div>
      <div style={grid3}>
        <MetricCard label="Pending Review" value={pending.length} sub="Cases" />
        <MetricCard label="Reviewed Today"  value={0}            sub="Completed" />
        <MetricCard label="Total Reviewed"  value={0}            sub="All time" />
      </div>
      <Card title="Cases Awaiting MD Review">
        <div style={{overflowX:"auto"}}>
          <table style={tableStyle}>
            <thead><tr>{["Appt ID","Patient","Doctor","Slot","Complaint","Action"].map(h=><Th key={h}>{h}</Th>)}</tr></thead>
            <tbody>
              {pending.map(a => (
                <tr key={a.apptId}>
                  <Td><code style={codeStyle}>{a.apptId}</code></Td>
                  <Td style={{fontWeight:500}}>{a.patientName}</Td>
                  <Td>{a.doctorName || "—"}</Td>
                  <Td>{a.slot}</Td>
                  <Td style={{maxWidth:150, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap"}}>{a.complaint || "—"}</Td>
                  <Td>
                    <button style={btnPrimary} onClick={()=>onReview(a)}>Review →</button>
                  </Td>
                </tr>
              ))}
              {pending.length === 0 && <tr><Td colSpan={6}><Empty>No cases pending review</Empty></Td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function MDReview({ appointment, toast, onDone }) {
  const { profile } = useAuth();
  const [prescription, setPrescription] = useState(null);
  const [comment, setComment]           = useState("");
  const [recommendation, setRecommendation] = useState("Approved — No changes needed");
  const [followup, setFollowup]         = useState("");
  const [saving, setSaving]             = useState(false);

  useEffect(() => {
    if (!appointment) return;
    getPrescriptionByAppt(appointment.apptId).then(setPrescription);
  }, [appointment]);

  if (!appointment) {
    return (
      <div style={{textAlign:"center", padding:"40px 20px", color:"#aaa"}}>
        <div style={{fontSize:32, marginBottom:12}}>🩺</div>
        <div style={{fontSize:14}}>No case selected</div>
        <div style={{fontSize:12, marginTop:4}}>Select a case from the Review Queue</div>
      </div>
    );
  }

  async function handleSubmit() {
    if (!comment.trim()) return toast("Please add your review comment");
    setSaving(true);
    try {
      await saveMDReview({
        apptId: appointment.apptId,
        patientName: appointment.patientName,
        reviewerName: profile?.name || "MD",
        reviewerId: profile?.uid || "md",
        comment, recommendation, followup,
      });
      await updateAppointmentStatus(appointment.apptId, "Completed", { mdReviewed: true });
      toast("MD review submitted for " + appointment.apptId);
      setComment(""); setFollowup("");
      onDone && onDone();
    } catch(err) {
      toast("Error: " + err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={grid2}>
      <Card title={`Case: ${appointment.apptId} — ${appointment.patientName}`}>
        <div style={{background:"#f5f4f1", borderRadius:8, padding:12, marginBottom:12}}>
          <InfoRow label="Patient UID"  value={appointment.patientUid || "—"} />
          <InfoRow label="Doctor"       value={appointment.doctorName || "—"} />
          <InfoRow label="Date / Slot"  value={`${appointment.date || ""} ${appointment.slot || ""}`} />
          <InfoRow label="Complaint"    value={appointment.complaint || "—"} />
        </div>

        {prescription ? (
          <>
            <div style={{fontSize:12, fontWeight:500, color:"#666", marginBottom:8}}>Prescription Issued</div>
            {prescription.medicines?.map((m,i) => (
              <div key={i} style={{display:"flex", justifyContent:"space-between", padding:"7px 0", borderBottom:"0.5px solid #f0efe8", fontSize:13}}>
                <span style={{fontWeight:500}}>{m.name}</span>
                <span style={{color:"#888", fontSize:12}}>{m.frequency} · {m.duration} · {m.timing}</span>
              </div>
            ))}
            {prescription.notes && (
              <div style={{marginTop:12, padding:10, background:"#fafaf8", borderRadius:8, fontSize:13, color:"#555", lineHeight:1.5}}>
                <span style={{fontSize:11, color:"#888", display:"block", marginBottom:4}}>Doctor notes</span>
                {prescription.notes}
              </div>
            )}
            {prescription.transcript && (
              <div style={{marginTop:10}}>
                <div style={{fontSize:11, color:"#888", marginBottom:4}}>Original voice transcript ({prescription.language})</div>
                <div style={{fontSize:12, color:"#666", background:"#f5f4f1", padding:10, borderRadius:8, lineHeight:1.5, fontStyle:"italic"}}>
                  "{prescription.transcript}"
                </div>
              </div>
            )}
          </>
        ) : (
          <Empty>No prescription data found</Empty>
        )}
      </Card>

      <Card title="Add MD Review">
        <FormField label="MD Comment *">
          <textarea style={{...inputStyle, height:100, resize:"none"}} value={comment}
            onChange={e=>setComment(e.target.value)}
            placeholder="Expert review, clinical observations, suggested modifications..." />
        </FormField>
        <FormField label="Recommendation">
          <select style={inputStyle} value={recommendation} onChange={e=>setRecommendation(e.target.value)}>
            {[
              "Approved — No changes needed",
              "Approved with modifications",
              "Refer to specialist",
              "Further tests required",
              "Dosage adjustment needed",
              "Adverse reaction risk — review",
            ].map(o=><option key={o}>{o}</option>)}
          </select>
        </FormField>
        <FormField label="Follow-up Instructions">
          <textarea style={{...inputStyle, height:72, resize:"none"}} value={followup}
            onChange={e=>setFollowup(e.target.value)}
            placeholder="Follow-up timeline, diet, lifestyle instructions for patient..." />
        </FormField>
        <button style={btnPrimary} onClick={handleSubmit} disabled={saving}>
          {saving ? "Submitting..." : "Submit MD Review ✓"}
        </button>
      </Card>
    </div>
  );
}

function Card({ title, children }) {
  return <div style={{background:"#fff",border:"0.5px solid #e8e7e0",borderRadius:12,padding:16,marginBottom:12}}><div style={{fontSize:13,fontWeight:500,color:"#1a1a1a",marginBottom:14}}>{title}</div>{children}</div>;
}
function MetricCard({ label, value, sub }) {
  return <div style={{background:"#f5f4f1",borderRadius:10,padding:12}}><div style={{fontSize:11,color:"#888",marginBottom:4}}>{label}</div><div style={{fontSize:22,fontWeight:500,color:"#1a1a1a"}}>{value}</div>{sub&&<div style={{fontSize:11,color:"#639922",marginTop:2}}>{sub}</div>}</div>;
}
function InfoRow({ label, value }) {
  return <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:5}}><span style={{color:"#888"}}>{label}</span><span style={{color:"#1a1a1a",fontWeight:500}}>{value}</span></div>;
}
function FormField({ label, children }) { return <div style={{marginBottom:12}}><label style={{display:"block",fontSize:11,fontWeight:500,color:"#666",marginBottom:4}}>{label}</label>{children}</div>; }
function Th({ children }) { return <th style={{padding:"7px 10px",textAlign:"left",fontSize:11,fontWeight:500,color:"#888",borderBottom:"0.5px solid #e8e7e0"}}>{children}</th>; }
function Td({ children, colSpan, style }) { return <td colSpan={colSpan} style={{padding:"9px 10px",borderBottom:"0.5px solid #f0efe8",fontSize:13,...style}}>{children}</td>; }
function Empty({ children }) { return <div style={{fontSize:13,color:"#bbb",textAlign:"center",padding:"16px 0"}}>{children}</div>; }

const inputStyle  = { width:"100%",padding:"8px 10px",border:"0.5px solid #d0cfc8",borderRadius:8,fontSize:13,color:"#1a1a1a",background:"#fff",outline:"none",marginBottom:0,boxSizing:"border-box" };
const btnPrimary  = { width:"100%",padding:"10px",background:"#1a1a1a",color:"#fff",border:"none",borderRadius:8,fontSize:13,fontWeight:500,cursor:"pointer" };
const codeStyle   = { fontFamily:"monospace",fontSize:11,background:"#e6f1fb",color:"#185fa5",padding:"2px 7px",borderRadius:5 };
const tableStyle  = { width:"100%",borderCollapse:"collapse",fontSize:13 };
const grid2       = { display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 };
const grid3       = { display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginBottom:14 };

