import React, {useEffect,useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import "./styles.css";

// The Vite dev server and the Express API run on different ports. Keep
// production same-origin requests intact, while making `npm run dev` work
// without requiring a local VITE_API_URL override.
const API=(import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:8787" : "")).replace(/\/$/,"");

const starter={
 status:"continue",
 question:"How do you prefer to learn new things?",
 options:["Hands-on practice","Theory first","Learn when needed","With guidance","Visual learning","A mix of everything"],
 companion_message:"Nice choice. Learning by doing is a powerful way to grow."
};

const robotMessages=[
 "I’m learning how you think — one answer at a time.",
 "Interesting. I’m checking what actually drives you.",
 "That gives me a useful signal. Let’s go one layer deeper.",
 "I’m connecting that answer with what you said earlier.",
 "Good. I’m looking for evidence, not a label.",
 "Your answer changed the picture a little. Let’s test it.",
 "Almost there. I’m narrowing the possibilities.",
 "Real-world behavior tells me more than a job title."
];

function TypeRobot({text}){
 const [shown,setShown]=useState("");
 useEffect(()=>{
  setShown("");
  let i=0;
  const id=setInterval(()=>{i++;setShown(text.slice(0,i));if(i>=text.length)clearInterval(id)},18);
  return()=>clearInterval(id);
 },[text]);
 return <>{shown}</>;
}

function Thinking({percent}){
 return <div className="thinking">
  <div className="runner">
   <div className="head"></div><div className="body"></div><div className="arm a"></div><div className="arm b"></div>
   <div className="leg a"></div><div className="leg b"></div><div className="wheel w1"></div><div className="wheel w2"></div><div className="bike"></div>
  </div>
  <div className="thinking-copy">
   <div><b>Thinking</b><span>{percent}%</span></div>
   <div className="thinking-dots">• • • • • • • • • • •</div>
  </div>
 </div>
}

function App(){
 const [q,setQ]=useState(starter);
 const [history,setHistory]=useState([]);
 const [selected,setSelected]=useState([]);
 const [custom,setCustom]=useState("");
 const [turn,setTurn]=useState(0);
 const [loading,setLoading]=useState(false);
 const [robot,setRobot]=useState(starter.companion_message);
 const [tab,setTab]=useState("who");
 const [result,setResult]=useState(null);
 const [dark,setDark]=useState(false);
 const [thinkingPct,setThinkingPct]=useState(0);

 const progress=Math.min((turn/20)*100,100);

 useEffect(()=>{
  if(!loading) return;
  setThinkingPct(7);
  const id=setInterval(()=>setThinkingPct(p=>p>=94?94:p+Math.floor(Math.random()*9)+2),180);
  return()=>clearInterval(id);
 },[loading]);

 function speak(text){setRobot(text||robotMessages[turn%robotMessages.length])}

 function choose(x){setSelected(p=>p.includes(x)?p.filter(v=>v!==x):[...p,x])}

 async function next(){
  const customAnswer=custom.trim();
  const answers=[...selected,...(customAnswer?[customAnswer]:[])];
  if(!answers.length||loading)return;
  const answer=answers.join(" + ");
  const nh=[...history,{question:q.question,answer}];
  setLoading(true); setThinkingPct(10);
  speak("Let me connect that with what you’ve told me so far…");
  try{
   const r=await fetch(`${API}/api/interview`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({history:nh,turn:turn+1})});
   const data=await r.json();
   setHistory(nh); setTurn(turn+1); setSelected([]);setCustom("");
   if(data.status==="complete"||turn+1>=20){
    setThinkingPct(100);
    setQ(data);
    speak("We’ve got enough evidence. Now I’m connecting your strongest signals.");
    setLoading(false);
    await loadResult(nh);
    setTab("career");
   }else{
    setQ(data);
    speak(data.companion_message||robotMessages[(turn+1)%robotMessages.length]);
    setLoading(false);
   }
  }catch(e){
   setLoading(false);
   speak("The connection blinked for a moment. Your answers are safe — try again.");
  }
 }

 async function loadResult(h){
  setLoading(true);setThinkingPct(25);
  try{
   const r=await fetch(`${API}/api/career-result`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({history:h})});
   const d=await r.json();setResult(d);
   speak(d.companion_message||"I’ve connected the signals. Now we can test them in the real world.");
  }catch{setResult(null)}
  finally{setLoading(false);setThinkingPct(100)}
 }

 function reset(){setQ(starter);setHistory([]);setSelected([]);setCustom("");setTurn(0);setResult(null);setTab("who");speak(starter.companion_message)}

 const tabs=[
  ["who","Who are you?","●"],
  ["career","Your career","◎"],
  ["roadmap","Roadmap","◇"],
  ["explore","Explore careers","◈"]
 ];

 return <div className={dark?"app dark":"app"}>
  <aside className="sidebar">
   <div className="brand"><div className="logo"><i></i><i></i><i></i></div><div><strong>FindMyCareer</strong><small>Discover&nbsp;&nbsp; Build&nbsp;&nbsp; Belong</small></div></div>
   <nav>{tabs.map(([id,label,icon])=><button key={id} className={tab===id?"nav active":"nav"} onClick={()=>id!=="who"&&id!=="career"&&!result?null:setTab(id)}><b>{icon}</b><span>{label}{id==="roadmap"&&<em>BuildMyLogic</em>}</span></button>)}</nav>
   <div className="side-card"><strong>Same you.<br/>A bigger future.</strong><div className="mountains"/></div>
   <div className="profile"><div className="avatar">I</div><div><strong>Irfan</strong><small>Keep going 🚀</small></div><span>›</span></div>
  </aside>

  <main>
   <header><div className="quote">“Better questions. A brighter you.”</div><div className="header-actions"><button className="circle" onClick={()=>setDark(!dark)}>{dark?"☀":"☼"}</button><button className="signout" onClick={reset}>↪ &nbsp; Restart</button></div></header>

   <section className="content">
    <div className="card">
     {tab==="who"&&<Interview q={q} selected={selected} custom={custom} setCustom={setCustom} choose={choose} next={next} loading={loading} turn={turn} progress={progress} thinkingPct={thinkingPct}/>}
     {tab==="career"&&<Career result={result} onRoadmap={()=>setTab("roadmap")} onExplore={()=>setTab("explore")}/>}
     {tab==="roadmap"&&<Roadmap result={result}/>}
     {tab==="explore"&&<Explore result={result}/>}
    </div>
    <aside className="companion">
     <div className="scribble top">It starts<br/>with knowing you.</div>
     <div className="robot-wrap"><div className="robot"><div className="eye"></div><div className="eye"></div><div className="mouth">⌣</div></div></div>
     <div className="bubble"><p><TypeRobot text={robot}/></p></div>
     <div className="note">Real skills<br/>open real<br/>opportunities.<i/></div>
     <div className="landscape"><div className="person">●</div><div className="scribble bottom">Curiosity<br/>today.<br/>Career<br/>tomorrow.</div></div>
    </aside>
   </section>
  </main>
 </div>
}

function Interview({q,selected,custom,setCustom,choose,next,loading,turn,progress,thinkingPct}){
 return <>
  <div className="section-title"><strong>Who are you?</strong><span>{Math.min(turn+1,20)}/20</span></div>
  <div className="progress"><div style={{width:`${progress}%`}}/></div>
  {loading?<div className="generating"><p className="eyebrow">ADAPTIVE THINKING</p><h1>I’m finding the next question for you.</h1><p className="sub">I’m comparing your latest answer with the signals already collected.</p><Thinking percent={thinkingPct}/></div>:
  <>
   <div className="question-block"><p className="eyebrow">GETTING TO KNOW YOU</p><h1>{q.question}</h1><p className="sub">Pick what feels closest. You can also write your own answer.</p></div>
   <div className="options">{q.options?.map((o,i)=><button key={o} className={selected.includes(o)?"option selected":"option"} onClick={()=>choose(o)}><div className={`option-icon i${i%6}`} aria-hidden="true">
  {[
    <svg viewBox="0 0 24 24"><path d="M5 5h14v14H5z"/><path d="M8 15l3-3 2 2 3-4"/></svg>,
    <svg viewBox="0 0 24 24"><path d="M4 8a8 8 0 0 1 16 0v9a3 3 0 0 1-3 3h-1v-7h-2v7h-1a3 3 0 0 1-3-3V8a6 6 0 0 0-6 0"/><path d="M8 11h8"/></svg>,
    <svg viewBox="0 0 24 24"><path d="M13 2L4 14h6l-1 8 11-14h-7z"/></svg>,
    <svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20c.5-3 2.4-5 6-5s5.5 2 6 5"/><path d="M13 16c3.4-1 7 .6 8 4"/></svg>,
    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 4v3M20 12h-3M12 20v-3M4 12h3"/></svg>,
    <svg viewBox="0 0 24 24"><path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>
  ][i%6]}
</div><div><strong>{o}</strong><span>{["Build and experiment","Understand deeply","Use it when needed","Learn with people","See it visually","Adapt to the situation"][i%6]}</span></div>{selected.includes(o)&&<b className="check">✓</b>}</button>)}</div>
   <div className="custom-answer"><span>✎</span><input value={custom} onChange={e=>setCustom(e.target.value)} onKeyDown={e=>e.key==="Enter"&&next()} placeholder="Or tell me in your own words…"/></div>
   <div className="controls"><button className="back" disabled>← &nbsp; Back</button><button className="next primary" onClick={next} disabled={!selected.length&&!custom.trim()}>Next &nbsp;→</button></div>
  </>}
 </>
}

function Career({result,onRoadmap,onExplore}){
 if(!result)return <div className="empty"><div>✦</div><h1>Finish your interview first.</h1><p>Your career map will appear here after the adaptive interview.</p></div>;
 return <div className="results"><p className="eyebrow">YOUR CAREER</p><h1>Your strongest career direction</h1><div className="hero-career"><div><small>PRIMARY HYPOTHESIS</small><h2>{result.primary.title}</h2><p>{result.primary.why?.join(" • ")}</p></div><div className="fit">{result.primary.fit}<small>FIT</small></div></div><h3>Nearby matches</h3><div className="match-grid">{result.matches?.map(m=><div className="match" key={m.title}><b>{m.title}</b><span>{m.fit}</span><p>{m.why}</p><small>{m.signal}</small></div>)}</div><div className="controls"><button className="back" onClick={onExplore}>Explore careers</button><button className="next primary" onClick={onRoadmap}>Build my roadmap →</button></div></div>
}

function Roadmap({result}){
 if(!result)return <div className="empty"><h1>Roadmap comes after your career map.</h1></div>;
 return <div className="results"><p className="eyebrow">BUILDMYLOGIC ROADMAP</p><h1>From interest → evidence → opportunity</h1><p className="sub">This is a practical progression. Each stage produces proof you can show, not just another certificate.</p><div className="roadmap">{result.roadmap?.map((s,i)=><div className="road" key={s.stage}><div className="num">{i+1}</div><div><small>{s.stage}</small><h3>{s.goal}</h3><div className="chips">{s.skills?.map(x=><span key={x}>{x}</span>)}</div><p><b>Project:</b> {s.project}</p><p><b>Proof:</b> {s.proof}</p></div></div>)}</div></div>
}

function Explore({result}){
 if(!result)return <div className="empty"><h1>Finish your interview to explore nearby careers.</h1></div>;
 return <div className="results"><p className="eyebrow">EXPLORE CAREERS</p><h1>Careers near your strongest signals</h1><p className="sub">These are not random alternatives. They are adjacent directions worth testing with small real-world experiments.</p><div className="explore">{result.explore?.map(c=><div className="explore-card" key={c.title}><div><h3>{c.title}</h3><p>{c.why}</p><small>Try this: {c.try}</small></div><strong>{c.fit}</strong></div>)}</div></div>
}

createRoot(document.getElementById("root")).render(<App/>);
