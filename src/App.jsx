// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { useState } from "react";
import { useAuth } from "./useAuth";
import LoginPage from "./LoginPage";
import { FODashboard, FORegister, FOAppointments, FOQueue, FOPatients } from "./FrontOffice";
import { DoctorDashboard, DoctorQueue, DoctorConsult, DoctorHistory } from "./Doctor";
import { MDDashboard, MDReview } from "./MDReview";

const NAV = {
  front_office: [
    { id:"fo-dashboard",    label:"Dashboard",        icon:"▦" },
    { id:"fo-register",     label:"Register Patient", icon:"+" },
    { id:"fo-appointments", label:"Appointments",     icon:"◷" },
    { id:"fo-queue",        label:"Queue",            icon:"≡" },
    { id:"fo-patients",     label:"Patients",         icon:"♡" },
  ],
  doctor: [
    { id:"dr-dashboard", label:"Dashboard",    icon:"▦" },
    { id:"dr-queue",     label:"My Queue",     icon:"≡" },
    { id:"dr-consult",   label:"Consultation", icon:"✦" },
    { id:"dr-history",   label:"History",      icon:"◷" },
  ],
  md: [
    { id:"md-dashboard", label:"Review Queue", icon:"▦" },
    { id:"md-review",    label:"Add Review",   icon:"✔" },
  ],
};

function Toast({ msg }) {
  if (!msg) return null;
  return (
    <div style={{position:"fixed",bottom:20,right:20,background:"#1a1a1a",color:"#fff",
      padding:"10px 18px",borderRadius:10,fontSize:13,zIndex:9999,
      boxShadow:"0 4px 16px rgba(0,0,0,0.15)"}}>
      {msg}
    </div>
  );
}

export default function App() {
  const { user, profile, loading, logout } = useAuth();
  const [screen, setScreen]               = useState(null);
  const [toast, setToast]                 = useState("");
  const [prefillUid, setPrefillUid]       = useState(null);
  const [activeQueueItem, setActiveQueueItem] = useState(null);
  const [reviewAppt, setReviewAppt]       = useState(null);

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  function getDefaultScreen(role) {
    return { front_office:"fo-dashboard", doctor:"dr-dashboard", md:"md-dashboard" }[role] || "fo-dashboard";
  }

  if (loading) {
    return (
      <div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",background:"#f5f4f1",fontFamily:"system-ui,sans-serif"}}>
        <div style={{textAlign:"center"}}>
          <div style={{fontSize:32,fontWeight:600,letterSpacing:-1,color:"#1a1a1a",marginBottom:8}}>SIGNN</div>
          <div style={{fontSize:13,color:"#888"}}>Loading...</div>
        </div>
      </div>
    );
  }

  if (!user || !profile) return <LoginPage />;

  const role    = profile.role || "front_office";
  const navItems = NAV[role] || NAV.front_office;
  const current  = screen || getDefaultScreen(role);

  function renderScreen() {
    switch(current) {
      // Front Office
      case "fo-dashboard":    return <FODashboard toast={showToast} />;
      case "fo-register":     return <FORegister  toast={showToast} onPatientCreated={(uid,name)=>{ setPrefillUid(uid); }} />;
      case "fo-appointments": return <FOAppointments toast={showToast} prefillUid={prefillUid} />;
      case "fo-queue":        return <FOQueue     toast={showToast} />;
      case "fo-patients":     return <FOPatients  toast={showToast} />;
      // Doctor
      case "dr-dashboard":    return <DoctorDashboard />;
      case "dr-queue":        return <DoctorQueue toast={showToast} onConsult={(q)=>{ setActiveQueueItem(q); setScreen("dr-consult"); }} />;
      case "dr-consult":      return <DoctorConsult queueItem={activeQueueItem} toast={showToast} onComplete={()=>setScreen("dr-queue")} />;
      case "dr-history":      return <DoctorHistory />;
      // MD
      case "md-dashboard":    return <MDDashboard onReview={(a)=>{ setReviewAppt(a); setScreen("md-review"); }} />;
      case "md-review":       return <MDReview appointment={reviewAppt} toast={showToast} onDone={()=>setScreen("md-dashboard")} />;
      default: return null;
    }
  }

  const TITLES = {
    "fo-dashboard":"Dashboard","fo-register":"Register Patient","fo-appointments":"Appointments",
    "fo-queue":"Queue Management","fo-patients":"Patient Registry",
    "dr-dashboard":"Dashboard","dr-queue":"My Queue","dr-consult":"Consultation Room","dr-history":"History",
    "md-dashboard":"Review Queue","md-review":"Add Review",
  };

  const ROLE_LABELS = { front_office:"Front Office", doctor:"Doctor", md:"MD / Senior" };

  return (
    <div style={{display:"flex",height:"100vh",background:"#f5f4f1",fontFamily:"system-ui,-apple-system,sans-serif",overflow:"hidden"}}>
      {/* Sidebar */}
      <div style={{width:196,background:"#fff",borderRight:"0.5px solid #e8e7e0",display:"flex",flexDirection:"column",flexShrink:0}}>
        {/* Logo */}
        <div style={{padding:"16px 14px",borderBottom:"0.5px solid #e8e7e0"}}>
          <div style={{fontSize:18,fontWeight:600,letterSpacing:-0.5,color:"#1a1a1a"}}>SIGNN</div>
          <div style={{fontSize:11,color:"#888",marginTop:1}}>{profile.clinicName || "Smart Clinic"}</div>
        </div>

        {/* User info */}
        <div style={{padding:"10px 14px",borderBottom:"0.5px solid #e8e7e0",display:"flex",alignItems:"center",gap:8}}>
          <div style={{width:28,height:28,borderRadius:"50%",background:"#e6f1fb",color:"#185fa5",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:500,flexShrink:0}}>
            {(profile.name||"U").slice(0,2).toUpperCase()}
          </div>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:12,fontWeight:500,color:"#1a1a1a",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{profile.name}</div>
            <div style={{fontSize:10,color:"#888"}}>{ROLE_LABELS[role]}</div>
          </div>
        </div>

        {/* Nav */}
        <div style={{flex:1,padding:"8px 6px",overflowY:"auto"}}>
          {navItems.map(item => (
            <div key={item.id}
              onClick={() => setScreen(item.id)}
              style={{
                display:"flex", alignItems:"center", gap:8, padding:"7px 8px",
                margin:"1px 0", borderRadius:8, cursor:"pointer", fontSize:13,
                color: current===item.id ? "#1a1a1a" : "#666",
                background: current===item.id ? "#f5f4f1" : "transparent",
                fontWeight: current===item.id ? 500 : 400,
                transition:"all 0.12s",
              }}>
              <span style={{width:16,textAlign:"center",fontSize:13,flexShrink:0}}>{item.icon}</span>
              {item.label}
            </div>
          ))}
        </div>

        {/* Logout */}
        <div style={{padding:"10px 8px",borderTop:"0.5px solid #e8e7e0"}}>
          <button onClick={logout} style={{
            width:"100%",padding:"7px 8px",background:"transparent",border:"0.5px solid #e8e7e0",
            borderRadius:8,fontSize:12,cursor:"pointer",color:"#888",textAlign:"left",
            display:"flex",alignItems:"center",gap:6,
          }}>
            <span>←</span> Sign out
          </button>
        </div>
      </div>

      {/* Main */}
      <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
        {/* Topbar */}
        <div style={{padding:"11px 20px",background:"#fff",borderBottom:"0.5px solid #e8e7e0",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
          <div>
            <div style={{fontSize:15,fontWeight:500,color:"#1a1a1a"}}>{TITLES[current]}</div>
            <div style={{fontSize:11,color:"#888",marginTop:1}}>
              {new Date().toLocaleDateString("en-IN",{weekday:"long",day:"2-digit",month:"short",year:"numeric"})} · {profile.clinicName || "SIGNN Clinic"}
            </div>
          </div>
          <span style={{background:"#eaf3de",color:"#3b6d11",padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:500}}>
            ● System Live
          </span>
        </div>

        {/* Content */}
        <div style={{flex:1,overflowY:"auto",padding:"16px 20px"}}>
          {renderScreen()}
        </div>
      </div>

      <Toast msg={toast} />
    </div>
  );
}

