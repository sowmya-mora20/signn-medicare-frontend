// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { useState, useEffect } from "react";
import {
  createPatient, listenPatients, createAppointment,
  listenTodayAppointments, updateAppointmentStatus,
  listenQueue, addToQueue, updateQueueStatus,
} from "./firebase";
import { useAuth } from "./useAuth";

const SLOTS = [
  "09:00","09:30","10:00","10:30","11:00","11:30",
  "12:00","12:30","14:00","14:30","15:00","15:30",
  "16:00","16:30","17:00","17:30","18:00","18:30",
  "19:00","19:30",
];

function todayLocalYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function Toast({ message }) {
  if (!message) return null;
  return (
    <div style={{
      position:"fixed", bottom:20, right:20,
      background:"#1a1a1a", color:"#fff", padding:"10px 18px",
      borderRadius:10, fontSize:13, zIndex:9999,
      animation:"fadeIn 0.2s ease",
    }}>{message}</div>
  );
}

function Badge({ status }) {
  const map = {
    "Booked":          { bg:"#faeeda", color:"#854f0b" },
    "Waiting":         { bg:"#faeeda", color:"#854f0b" },
    "In Queue":        { bg:"#e6f1fb", color:"#185fa5" },
    "In Consultation": { bg:"#e6f1fb", color:"#185fa5" },
    "Completed":       { bg:"#eaf3de", color:"#3b6d11" },
    "Cancelled":       { bg:"#fcebeb", color:"#a32d2d" },
  };
  const s = map[status] || { bg:"#f1efe8", color:"#5f5e5a" };
  return (
    <span style={{ ...s, padding:"3px 9px", borderRadius:20, fontSize:11, fontWeight:500 }}>
      {status}
    </span>
  );
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────────
export function FODashboard({ toast }) {
  const [appointments, setAppointments] = useState([]);
  const [queue, setQueue]               = useState([]);

  useEffect(() => {
    const u1 = listenTodayAppointments(setAppointments);
    const u2 = listenQueue(setQueue);
    return () => { u1(); u2(); };
  }, []);

  const completed = appointments.filter(a => a.status === "Completed").length;
  const inQueue   = queue.filter(q => q.status !== "Completed").length;

  return (
    <div>
      <div style={grid4}>
        <MetricCard label="Today's Patients" value={appointments.length} sub="Appointments booked" />
        <MetricCard label="In Queue" value={inQueue} sub="Active now" />
        <MetricCard label="Completed" value={completed} sub="Consultations done" />
        <MetricCard label="Pending MD Review" value={appointments.filter(a=>a.status==="Completed"&&!a.mdReviewed).length} sub="Cases" />
      </div>
      <div style={grid2}>
        <Card title="Live Queue">
          {queue.slice(0,5).map(q => (
            <QueueItem key={q.id} q={q} onUpdate={async(status)=>{
              await updateQueueStatus(q.id, status);
              toast(q.patientName + " status → " + status);
            }} />
          ))}
          {queue.length === 0 && <Empty>No patients in queue today</Empty>}
        </Card>
        <Card title="Today's Appointments">
          <div style={{overflowX:"auto"}}>
            <table style={tableStyle}>
              <thead><tr>{["Appt ID","Patient","Slot","Doctor","Status"].map(h=><Th key={h}>{h}</Th>)}</tr></thead>
              <tbody>
                {appointments.map(a => (
                  <tr key={a.apptId} style={{cursor:"pointer"}}>
                    <Td><code style={codeStyle}>{a.apptId}</code></Td>
                    <Td>{a.patientName}</Td>
                    <Td>{a.slot}</Td>
                    <Td>{a.doctorName || "—"}</Td>
                    <Td><Badge status={a.status} /></Td>
                  </tr>
                ))}
                {appointments.length === 0 && <tr><Td colSpan={5}><Empty>No appointments today</Empty></Td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─── REGISTER PATIENT ────────────────────────────────────────────────────────
export function FORegister({ toast, onPatientCreated }) {
  const [form, setForm] = useState({ name:"", phone:"", email:"", age:"", gender:"Male", complaint:"", feeStatus:"Paid" });
  const [uid, setUid]   = useState(null);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent]   = useState([]);

  useEffect(() => {
    const unsub = listenPatients((pts) => setRecent(pts.slice(0,5)));
    return unsub;
  }, []);

  const f = (k) => (e) => setForm(p => ({...p, [k]: e.target.value}));

  async function handleRegister(e) {
    e.preventDefault();
    if (!form.name || !form.phone) return toast("Name and phone required");
    setLoading(true);
    try {
      const newUid = await createPatient(form);
      setUid(newUid);
      onPatientCreated && onPatientCreated(newUid, form.name);
      toast("Patient registered! UID: " + newUid);
      setForm({ name:"", phone:"", email:"", age:"", gender:"Male", complaint:"", feeStatus:"Paid" });
    } catch(err) {
      toast("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={grid2}>
      <Card title="Register New Patient">
        <form onSubmit={handleRegister}>
          <FormRow>
            <FormField label="Full Name *"><input style={input} value={form.name} onChange={f("name")} placeholder="Patient full name" /></FormField>
            <FormField label="Phone *"><input style={input} value={form.phone} onChange={f("phone")} placeholder="+91 XXXXX XXXXX" /></FormField>
          </FormRow>
          <FormRow>
            <FormField label="Email"><input style={input} type="email" value={form.email} onChange={f("email")} placeholder="email@example.com" /></FormField>
            <FormField label="Age"><input style={input} type="number" value={form.age} onChange={f("age")} placeholder="Years" /></FormField>
          </FormRow>
          <FormRow>
            <FormField label="Gender">
              <select style={input} value={form.gender} onChange={f("gender")}>
                {["Male","Female","Other"].map(o=><option key={o}>{o}</option>)}
              </select>
            </FormField>
            <FormField label="Enrollment Fee">
              <select style={input} value={form.feeStatus} onChange={f("feeStatus")}>
                {["Paid","Waived","Pending"].map(o=><option key={o}>{o}</option>)}
              </select>
            </FormField>
          </FormRow>
          <FormField label="Chief Complaint">
            <textarea style={{...input, height:64, resize:"none"}} value={form.complaint} onChange={f("complaint")} placeholder="Symptoms, reason for visit..." />
          </FormField>
          <button style={btnPrimary} type="submit" disabled={loading}>
            {loading ? "Registering..." : "Register & Generate UID"}
          </button>
        </form>

        {uid && (
          <div style={{marginTop:16, background:"#eaf3de", borderRadius:10, padding:12}}>
            <div style={{fontSize:12, color:"#3b6d11", marginBottom:4}}>Patient UID Generated</div>
            <code style={{...codeStyle, background:"#c0dd97", color:"#3b6d11", fontSize:14}}>{uid}</code>
          </div>
        )}
      </Card>

      <Card title="Recent Registrations">
        {recent.map(p => (
          <div key={p.uid} style={queueItemStyle}>
            <Avatar name={p.name} />
            <div style={{flex:1}}>
              <div style={{fontSize:13, fontWeight:500}}>{p.name}</div>
              <div style={{fontSize:11, color:"#888"}}>{p.uid} · {p.phone}</div>
            </div>
            <Badge status="Booked" />
          </div>
        ))}
        {recent.length === 0 && <Empty>No patients yet today</Empty>}
      </Card>
    </div>
  );
}

// ─── APPOINTMENTS ─────────────────────────────────────────────────────────────
export function FOAppointments({ toast, prefillUid }) {
  const { profile } = useAuth();
  const [patients, setPatients]           = useState([]);
  const [appointments, setAppointments]   = useState([]);
  const [form, setForm]                   = useState({ patientUid: prefillUid||"", doctorName:"Dr. Sharma", date:"", slot:"" });
  const [loading, setLoading]             = useState(false);

  useEffect(() => {
    const u1 = listenPatients(setPatients);
    const u2 = listenTodayAppointments(setAppointments);
    const today = todayLocalYmd();
    setForm(f => ({...f, date: today, patientUid: prefillUid||""}));
    return () => { u1(); u2(); };
  }, [prefillUid]);

  const bookedSlots = appointments.map(a => a.slot);
  const f = (k) => (e) => setForm(p => ({...p, [k]: e.target.value}));

  async function handleBook(e) {
    e.preventDefault();
    if (!form.patientUid || !form.slot) return toast("Select patient UID and time slot");
    const patient = patients.find(p => p.uid === form.patientUid);
    if (!patient) return toast("Patient UID not found");
    setLoading(true);
    try {
      const apptId = await createAppointment({
        ...form, patientName: patient.name,
        complaint: patient.complaint || "",
        status: "Booked", mdReviewed: false,
        clinicId: profile?.clinicName || "SIGNN",
      });
      await addToQueue({
        apptId, patientUid: form.patientUid,
        patientName: patient.name, complaint: patient.complaint || "",
        slot: form.slot, doctorName: form.doctorName,
      });
      toast("Appointment " + apptId + " booked at " + form.slot);
      setForm(f => ({...f, patientUid:"", slot:""}));
    } catch(err) {
      toast("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={grid2}>
      <Card title="Book Appointment">
        <form onSubmit={handleBook}>
          <FormField label="Patient UID">
            <input style={input} value={form.patientUid} onChange={f("patientUid")} placeholder="PT-2026-XXXX" list="patients-list" />
            <datalist id="patients-list">
              {patients.map(p=><option key={p.uid} value={p.uid}>{p.name}</option>)}
            </datalist>
          </FormField>
          <FormRow>
            <FormField label="Doctor">
              <select style={input} value={form.doctorName} onChange={f("doctorName")}>
                {["Dr. Sharma","Dr. Kavita","Dr. Reddy"].map(d=><option key={d}>{d}</option>)}
              </select>
            </FormField>
            <FormField label="Date (Mon–Sat)">
              <input style={input} type="date" value={form.date} onChange={f("date")} />
            </FormField>
          </FormRow>
          <div style={{fontSize:12, fontWeight:500, color:"#666", marginBottom:8}}>Select Time Slot</div>
          <div style={{display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:6, marginBottom:14}}>
            {SLOTS.map(s => {
              const booked = bookedSlots.includes(s);
              const sel = form.slot === s;
              return (
                <div key={s}
                  onClick={() => !booked && setForm(f=>({...f, slot:s}))}
                  style={{
                    padding:"7px 4px", textAlign:"center", fontSize:11, borderRadius:8, cursor:booked?"not-allowed":"pointer",
                    background: booked?"#f1efe8" : sel?"#1a1a1a" : "#eaf3de",
                    color: booked?"#aaa" : sel?"#fff" : "#3b6d11",
                    border: "0.5px solid " + (booked?"#d3d1c7" : sel?"#1a1a1a" : "transparent"),
                    transition:"all 0.1s",
                  }}>
                  {s}<br /><span style={{fontSize:10, opacity:0.7}}>{booked?"Booked":sel?"Selected":"Open"}</span>
                </div>
              );
            })}
          </div>
          <button style={btnPrimary} type="submit" disabled={loading}>
            {loading ? "Booking..." : "Confirm Appointment"}
          </button>
        </form>
      </Card>

      <Card title="Today's Appointments">
        <div style={{overflowX:"auto"}}>
          <table style={tableStyle}>
            <thead><tr>{["ID","Patient","Slot","Doctor","Status","Action"].map(h=><Th key={h}>{h}</Th>)}</tr></thead>
            <tbody>
              {appointments.map(a => (
                <tr key={a.apptId}>
                  <Td><code style={codeStyle}>{a.apptId}</code></Td>
                  <Td>{a.patientName}</Td>
                  <Td>{a.slot}</Td>
                  <Td>{a.doctorName}</Td>
                  <Td><Badge status={a.status} /></Td>
                  <Td>
                    {a.status === "Booked" && (
                      <button style={btnSm} onClick={async()=>{
                        await updateAppointmentStatus(a.apptId, "Cancelled");
                        toast("Cancelled " + a.apptId);
                      }}>Cancel</button>
                    )}
                  </Td>
                </tr>
              ))}
              {appointments.length === 0 && <tr><Td colSpan={6}><Empty>No appointments today</Empty></Td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ─── QUEUE MANAGEMENT ─────────────────────────────────────────────────────────
export function FOQueue({ toast }) {
  const [queue, setQueue] = useState([]);

  useEffect(() => {
    const unsub = listenQueue(setQueue);
    return unsub;
  }, []);

  return (
    <div style={grid2}>
      <Card title={`Queue Management — ${queue.filter(q=>q.status!=="Completed").length} active`}>
        {queue.map(q => (
          <QueueItem key={q.id} q={q} showActions onUpdate={async(status)=>{
            await updateQueueStatus(q.id, status);
            toast(q.patientName + " → " + status);
          }} />
        ))}
        {queue.length === 0 && <Empty>No patients in queue</Empty>}
      </Card>
      <Card title="Doctor Status">
        {[
          { name:"Dr. Sharma", spec:"General", status:"Busy" },
          { name:"Dr. Kavita", spec:"Pediatrics", status:"Available" },
          { name:"Dr. Reddy",  spec:"Internal Medicine", status:"On Break" },
        ].map(d => (
          <div key={d.name} style={queueItemStyle}>
            <Avatar name={d.name} />
            <div style={{flex:1}}>
              <div style={{fontSize:13, fontWeight:500}}>{d.name}</div>
              <div style={{fontSize:11, color:"#888"}}>{d.spec}</div>
            </div>
            <Badge status={d.status} />
          </div>
        ))}
      </Card>
    </div>
  );
}

// ─── PATIENTS REGISTRY ────────────────────────────────────────────────────────
export function FOPatients({ toast }) {
  const [patients, setPatients] = useState([]);
  const [search, setSearch]     = useState("");

  useEffect(() => {
    const unsub = listenPatients(setPatients);
    return unsub;
  }, []);

  const filtered = patients.filter(p =>
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    p.uid?.toLowerCase().includes(search.toLowerCase()) ||
    p.phone?.includes(search)
  );

  return (
    <Card title="Patient Registry" extra={
      <input style={{...input, width:200, padding:"5px 10px", fontSize:12}}
        placeholder="Search name, UID, phone..." value={search} onChange={e=>setSearch(e.target.value)} />
    }>
      <div style={{overflowX:"auto"}}>
        <table style={tableStyle}>
          <thead><tr>{["UID","Name","Phone","Age","Gender","Visits","Complaint","Registered"].map(h=><Th key={h}>{h}</Th>)}</tr></thead>
          <tbody>
            {filtered.map(p => (
              <tr key={p.uid}>
                <Td><code style={codeStyle}>{p.uid}</code></Td>
                <Td>{p.name}</Td>
                <Td>{p.phone}</Td>
                <Td>{p.age || "—"}</Td>
                <Td>{p.gender}</Td>
                <Td>{p.visits || 0}</Td>
                <Td style={{maxWidth:150, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap"}}>{p.complaint || "—"}</Td>
                <Td style={{fontSize:11, color:"#888"}}>{p.createdAt?.toDate ? p.createdAt.toDate().toLocaleDateString("en-IN") : "—"}</Td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><Td colSpan={8}><Empty>No patients found</Empty></Td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ─── REUSABLE COMPONENTS ─────────────────────────────────────────────────────
function QueueItem({ q, onUpdate, showActions }) {
  const statusColor = { "Completed":"#3b6d11","In Consultation":"#185fa5","Waiting":"#854f0b" };
  return (
    <div style={{...queueItemStyle, alignItems:"flex-start"}}>
      <div style={{
        width:28, height:28, borderRadius:"50%", background:"#e6f1fb",
        color:"#185fa5", display:"flex", alignItems:"center", justifyContent:"center",
        fontSize:12, fontWeight:500, flexShrink:0, marginTop:2,
      }}>{q.queueNumber}</div>
      <div style={{flex:1}}>
        <div style={{fontSize:13, fontWeight:500}}>{q.patientName}</div>
        <div style={{fontSize:11, color:"#888"}}>{q.apptId} · {q.slot} · {q.doctorName}</div>
        {q.complaint && <div style={{fontSize:11, color:"#aaa", marginTop:2}}>{q.complaint}</div>}
      </div>
      <div style={{display:"flex", flexDirection:"column", alignItems:"flex-end", gap:4}}>
        <Badge status={q.status} />
        {showActions && q.status !== "Completed" && (
          <div style={{display:"flex", gap:4}}>
            {q.status === "Waiting" && <button style={btnSm} onClick={()=>onUpdate("In Consultation")}>Start</button>}
            {q.status === "In Consultation" && <button style={btnSm} onClick={()=>onUpdate("Completed")}>Done</button>}
          </div>
        )}
      </div>
    </div>
  );
}

function Card({ title, extra, children }) {
  return (
    <div style={{background:"#fff", border:"0.5px solid #e8e7e0", borderRadius:12, padding:16, marginBottom:12}}>
      <div style={{display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:14}}>
        <div style={{fontSize:13, fontWeight:500, color:"#1a1a1a"}}>{title}</div>
        {extra}
      </div>
      {children}
    </div>
  );
}

function MetricCard({ label, value, sub }) {
  return (
    <div style={{background:"#f5f4f1", borderRadius:10, padding:12}}>
      <div style={{fontSize:11, color:"#888", marginBottom:4}}>{label}</div>
      <div style={{fontSize:22, fontWeight:500, color:"#1a1a1a"}}>{value}</div>
      {sub && <div style={{fontSize:11, color:"#639922", marginTop:2}}>{sub}</div>}
    </div>
  );
}

function Avatar({ name }) {
  const initials = (name||"").split(" ").map(w=>w[0]).join("").toUpperCase().slice(0,2);
  return (
    <div style={{width:32, height:32, borderRadius:"50%", background:"#e6f1fb", color:"#185fa5",
      display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:500, flexShrink:0}}>
      {initials}
    </div>
  );
}

function FormRow({ children }) { return <div style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10}}>{children}</div>; }
function FormField({ label, children }) { return <div><label style={{display:"block", fontSize:11, fontWeight:500, color:"#666", marginBottom:4}}>{label}</label>{children}</div>; }
function Th({ children }) { return <th style={{padding:"7px 10px", textAlign:"left", fontSize:11, fontWeight:500, color:"#888", borderBottom:"0.5px solid #e8e7e0"}}>{children}</th>; }
function Td({ children, colSpan, style }) { return <td colSpan={colSpan} style={{padding:"9px 10px", borderBottom:"0.5px solid #f0efe8", fontSize:13, ...style}}>{children}</td>; }
function Empty({ children }) { return <div style={{fontSize:13, color:"#bbb", textAlign:"center", padding:"16px 0"}}>{children}</div>; }

// Styles
const input = {
  width:"100%", padding:"8px 10px", border:"0.5px solid #d0cfc8", borderRadius:8,
  fontSize:13, color:"#1a1a1a", background:"#fff", outline:"none", marginBottom:10, boxSizing:"border-box",
};
const btnPrimary = {
  width:"100%", padding:"10px", background:"#1a1a1a", color:"#fff",
  border:"none", borderRadius:8, fontSize:13, fontWeight:500, cursor:"pointer",
};
const btnSm = {
  padding:"4px 10px", border:"0.5px solid #d0cfc8", borderRadius:6,
  background:"transparent", fontSize:12, cursor:"pointer", color:"#444",
};
const codeStyle = {
  fontFamily:"monospace", fontSize:11, background:"#e6f1fb", color:"#185fa5",
  padding:"2px 7px", borderRadius:5,
};
const queueItemStyle = {
  display:"flex", alignItems:"center", gap:10, padding:"9px 0",
  borderBottom:"0.5px solid #f0efe8",
};
const tableStyle = { width:"100%", borderCollapse:"collapse", fontSize:13 };
const grid2 = { display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 };
const grid4 = { display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:10, marginBottom:14 };

