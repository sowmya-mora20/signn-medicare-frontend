// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { useState } from "react";
import { useAuth } from "./useAuth";

const ROLES = [
  { value: "front_office", label: "Front Office", icon: "🏥" },
  { value: "doctor",       label: "Doctor",       icon: "👨‍⚕️" },
  { value: "md",           label: "MD / Senior",  icon: "🩺" },
];

// Demo accounts — pre-create these in Firebase Console or use the register form
const DEMO_ACCOUNTS = [
  { role: "front_office", email: "frontoffice@signn.co",  password: "signn@123", name: "Front Office Staff" },
  { role: "doctor",       email: "doctor@signn.co",       password: "signn@123", name: "Dr. Sharma" },
  { role: "md",           email: "md@signn.co",           password: "signn@123", name: "Dr. Senior MD" },
];

export default function LoginPage() {
  const { login, register } = useAuth();
  const [mode, setMode]           = useState("login");   // "login" | "register"
  const [email, setEmail]         = useState("");
  const [password, setPassword]   = useState("");
  const [name, setName]           = useState("");
  const [role, setRole]           = useState("front_office");
  const [clinicName, setClinic]   = useState("");
  const [error, setError]         = useState("");
  const [loading, setLoading]     = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(email, password, {
          name, role, clinicName, email,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setError(err.message.replace("Firebase: ", "").replace(/\(.*\)/, "").trim());
    } finally {
      setLoading(false);
    }
  }

  async function demoLogin(acc) {
    setError("");
    setLoading(true);
    try {
      await login(acc.email, acc.password);
    } catch {
      // If demo account doesn't exist, register it
      try {
        await register(acc.email, acc.password, {
          name: acc.name, role: acc.role,
          clinicName: "SIGNN Demo Clinic",
          email: acc.email,
          createdAt: new Date().toISOString(),
        });
      } catch (err2) {
        setError("Demo login failed. Please register manually.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        {/* Logo */}
        <div style={styles.logoWrap}>
          <div style={styles.logoMark}>S</div>
          <div>
            <div style={styles.logoText}>SIGNN Medicare</div>
            <div style={styles.logoSub}>Smart Clinic Platform</div>
          </div>
        </div>

        {/* Mode toggle */}
        <div style={styles.toggleWrap}>
          {["login","register"].map(m => (
            <button key={m} style={{...styles.toggleBtn, ...(mode===m?styles.toggleActive:{})}} onClick={()=>setMode(m)}>
              {m === "login" ? "Sign In" : "New Account"}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          {mode === "register" && (
            <>
              <Field label="Full Name" value={name} onChange={setName} placeholder="Dr. / Staff Name" />
              <Field label="Clinic Name" value={clinicName} onChange={setClinic} placeholder="Hospital / Clinic name" />
              <div style={styles.field}>
                <label style={styles.label}>Role</label>
                <div style={styles.roleGrid}>
                  {ROLES.map(r => (
                    <button key={r.value} type="button"
                      style={{...styles.roleBtn, ...(role===r.value?styles.roleBtnActive:{})}}
                      onClick={()=>setRole(r.value)}>
                      <span style={{fontSize:18}}>{r.icon}</span>
                      <span>{r.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          <Field label="Email" type="email" value={email} onChange={setEmail} placeholder="you@clinic.com" />
          <Field label="Password" type="password" value={password} onChange={setPassword} placeholder="••••••••" />

          {error && <div style={styles.error}>{error}</div>}

          <button type="submit" style={styles.submitBtn} disabled={loading}>
            {loading ? "Please wait..." : mode === "login" ? "Sign In →" : "Create Account →"}
          </button>
        </form>

        {mode === "login" && (
          <div style={styles.demoSection}>
            <div style={styles.demoLabel}>— Quick demo login —</div>
            <div style={styles.demoGrid}>
              {DEMO_ACCOUNTS.map(acc => (
                <button key={acc.role} style={styles.demoBtn} onClick={()=>demoLogin(acc)} disabled={loading}>
                  {ROLES.find(r=>r.value===acc.role)?.icon} {ROLES.find(r=>r.value===acc.role)?.label}
                </button>
              ))}
            </div>
            <div style={styles.demoNote}>
              Demo will auto-register the account if it doesn't exist yet.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, type="text", value, onChange, placeholder }) {
  return (
    <div style={styles.field}>
      <label style={styles.label}>{label}</label>
      <input type={type} value={value} onChange={e=>onChange(e.target.value)}
        placeholder={placeholder} style={styles.input} required />
    </div>
  );
}

const styles = {
  page: {
    minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center",
    background:"#f5f4f1", fontFamily:"system-ui, sans-serif",
  },
  card: {
    width: 420, background:"#fff", borderRadius:16, border:"0.5px solid #e0dfd8",
    padding:"32px 32px 24px", boxShadow:"0 2px 24px rgba(0,0,0,0.06)",
  },
  logoWrap: { display:"flex", alignItems:"center", gap:12, marginBottom:28 },
  logoMark: {
    width:40, height:40, borderRadius:10, background:"#1a1a1a", color:"#fff",
    display:"flex", alignItems:"center", justifyContent:"center",
    fontSize:20, fontWeight:600, letterSpacing:-1,
  },
  logoText: { fontSize:20, fontWeight:600, letterSpacing:-0.5, color:"#1a1a1a" },
  logoSub:  { fontSize:12, color:"#888", marginTop:1 },
  toggleWrap: {
    display:"flex", background:"#f5f4f1", borderRadius:10, padding:3, marginBottom:24,
  },
  toggleBtn: {
    flex:1, padding:"7px 0", border:"none", background:"transparent", borderRadius:8,
    fontSize:13, cursor:"pointer", color:"#666", fontWeight:400, transition:"all 0.15s",
  },
  toggleActive: { background:"#fff", color:"#1a1a1a", fontWeight:500, boxShadow:"0 1px 4px rgba(0,0,0,0.1)" },
  field:  { marginBottom:14 },
  label:  { display:"block", fontSize:12, fontWeight:500, color:"#666", marginBottom:5 },
  input:  {
    width:"100%", padding:"9px 12px", border:"0.5px solid #d0cfc8", borderRadius:8,
    fontSize:14, color:"#1a1a1a", background:"#fff", outline:"none",
    boxSizing:"border-box",
  },
  roleGrid: { display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:8 },
  roleBtn: {
    display:"flex", flexDirection:"column", alignItems:"center", gap:4,
    padding:"10px 6px", border:"0.5px solid #e0dfd8", borderRadius:8,
    background:"#fff", cursor:"pointer", fontSize:12, color:"#555",
    transition:"all 0.12s",
  },
  roleBtnActive: { border:"1.5px solid #1a1a1a", background:"#f5f4f1", color:"#1a1a1a", fontWeight:500 },
  error: {
    background:"#fcebeb", color:"#a32d2d", padding:"9px 12px", borderRadius:8,
    fontSize:13, marginBottom:12,
  },
  submitBtn: {
    width:"100%", padding:"11px", background:"#1a1a1a", color:"#fff",
    border:"none", borderRadius:8, fontSize:14, fontWeight:500, cursor:"pointer",
    marginTop:4, transition:"opacity 0.15s",
  },
  demoSection: { marginTop:20, paddingTop:16, borderTop:"0.5px solid #e8e7e0" },
  demoLabel: { fontSize:12, color:"#aaa", textAlign:"center", marginBottom:10 },
  demoGrid: { display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:8 },
  demoBtn: {
    padding:"8px 4px", border:"0.5px solid #e0dfd8", borderRadius:8,
    background:"#f9f8f5", cursor:"pointer", fontSize:12, color:"#444",
    transition:"all 0.12s",
  },
  demoNote: { fontSize:11, color:"#bbb", textAlign:"center", marginTop:8 },
};

