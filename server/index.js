import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config({ path: "server/.env" });

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

const PORT = process.env.PORT || 8787;
const MODEL = process.env.SARVAM_MODEL || "sarvam-105b";
const API_URL = process.env.SARVAM_API_URL || "https://api.sarvam.ai/v1/chat/completions";

const interviewSystem = `
You are FindMyCareer's adaptive career interviewer.

Run a 15-20 question interview. The next question must depend on the evidence already collected.
Do not repeat dimensions unnecessarily. Prefer scenario/tradeoff questions over generic preference questions.
Track: interests, work style, learning style, technical depth, motivation, impact vs technology, product orientation,
security/systems/data/AI/software/hardware signals, environment, risk tolerance, constraints, real experience vs stated interest.

Never claim the interview scientifically determines a career. We are generating hypotheses to validate through projects.

Return STRICT JSON only:
{
 "status":"continue"|"complete",
 "question":"...",
 "options":["...","..."],
 "companion_message":"1-2 warm sentences",
 "profile_update":{"dimensions":["..."],"evidence":["..."]}
}
`;

const resultSystem = `
You are the career synthesis engine for FindMyCareer.
Given an interview transcript, produce a practical career map.
Rank career hypotheses by fit based only on evidence in the transcript, not stereotypes.
Include primary and adjacent careers. Scores are heuristic fit indicators, NOT scientific probabilities.
For the roadmap, give an ordered skill/project progression from beginner to employable, with projects and evidence of ability.
Make the plan realistic for a student and emphasize building and validation.
Return STRICT JSON:
{
 "primary":{"title":"...","fit":0,"why":["...","...","..."]},
 "matches":[{"title":"...","fit":0,"why":"...","signal":"..."}],
 "roadmap":[{"stage":"...","goal":"...","skills":["..."],"project":"...","proof":"..."}],
 "explore":[{"title":"...","fit":0,"why":"...","try":"..."}],
 "companion_message":"..."
}
`;

const fallbackQuestions = [
["When you get a completely new problem, what pulls you in first?",["Build something and see it work","Understand how it works","Find the fastest practical solution","Understand who needs it and why","It depends"]],
["A working prototype exists. What do you want to improve next?",["Make the AI/model smarter","Make the system faster and reliable","Make the user experience better","Test whether people actually want it","Add an ambitious experiment"]],
["Which month-long challenge sounds most satisfying?",["Train/evaluate an AI model","Build a robust backend/system","Find and fix security weaknesses","Build an embedded/hardware system","Turn an idea into a usable product"]],
["When stuck, what do you naturally do?",["Study the underlying concept deeply","Experiment with approaches","Ask someone and iterate","Break it down and debug","Search, adapt, then improve"]],
["What would make you proud after six months?",["Deep technical mastery","Thousands of users","Solving a hard problem","Becoming excellent at practical engineering","Starting something that could become a business"]],
["A technically brilliant project has 100 users; a simple product has 10,000. Which attracts you?",["The 10,000-user product","The technically brilliant project","A combination","Depends on the problem","Not sure yet"]],
["How do you feel about mathematics when a project needs it?",["I enjoy going deep","I can handle it when needed","Prefer only practical math","Prefer avoiding math-heavy work","Depends on the topic"]],
["Which environment sounds natural?",["Fast startup","Research/innovation lab","Large engineering team","Freelance/independent","Building my own thing","Unsure"]],
["What makes a new project worth starting?",["New technical system","Real people benefit","Difficult puzzle","Something visible I can create","Opportunity/business"]],
["A user says your design is confusing, but you like it. What next?",["Observe users and change it","Defend it if technically sound","Run an experiment","Ask exactly where they got stuck","Focus on technical problems instead"]],
["Which failure frustrates you most?",["Unreliable technology","Nobody uses it","Not understanding why it works","Security/safety issue","Months of learning with nothing built"]],
["When have you really learned a technology?",["I can explain theory","I can build a project","I can debug without a tutorial","I can teach it","I can solve a real problem with it"]],
["You inherit a messy codebase. What sounds satisfying?",["Understand architecture","Refactor it","Find security bugs","Ship the key feature","Talk to users and decide changes"]],
["How much career uncertainty are you comfortable with?",["Prefer stability","Some uncertainty for learning","High risk/high upside","Flexibility matters most","Still figuring it out"]],
["If you could master one area, which would you choose?",["Intelligent systems/AI","Reliable software/systems","Security","Products/users","Data and patterns","Hardware/embedded"]],
["When a project becomes difficult, your instinct is:",["Understand completely","Make something work first","Keep experimenting","Get challenged by someone","Rethink the goal"]],
["What keeps you going after the initial excitement?",["Difficult learning","People need it","Technical depth","Income/opportunity","Becoming excellent"]],
["A product is struggling. What do you improve first?",["Core technology","Performance/reliability","Security/trust","User experience","Adoption/business","Investigate root cause"]],
["Which real-world experiment would you actually do next month?",["Deploy an AI feature","Build a serious full-stack product","Complete a security lab","Build a hardware/system project","Interview users and validate an idea","Analyze real data"]],
["What matters most in your future work?",["Technical mastery","Real-world impact","Freedom","Income/opportunity","Creating things people use","A balance"]]
];

function fallback(turn) {
  const q = fallbackQuestions[Math.min(turn, fallbackQuestions.length - 1)];
  return {
    status: turn >= 19 ? "complete" : "continue",
    question: q[0],
    options: q[1],
    companion_message: [
      "I’m learning how you think — one answer at a time.",
      "Interesting. I’m checking what actually drives you.",
      "That gives me a useful signal. Let’s go one layer deeper.",
      "I’m connecting that answer with what you said earlier.",
      "Good. I’m looking for evidence, not a label.",
      "Your answer changed the picture a little. Let’s test it.",
      "Almost there. I’m narrowing the possibilities.",
      "Real-world behavior tells me more than a job title."
    ][turn % 8],
    profile_update: { dimensions: [], evidence: [] }
  };
}

function extractText(data) {
  // Sarvam/OpenAI-compatible and alternate response shapes.
  const candidates = [
    data?.choices?.[0]?.message?.content,
    data?.choices?.[0]?.text,
    data?.message?.content,
    data?.output?.[0]?.content,
    data?.output?.[0]?.text,
    data?.response?.content,
    data?.response,
    data?.text,
    data?.content
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
    if (Array.isArray(c)) {
      const joined = c.map(x => typeof x === "string" ? x : (x?.text || x?.content || "")).join("");
      if (joined.trim()) return joined.trim();
    }
  }
  return null;
}

function cleanJson(text) {
  return String(text || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

async function sarvam(messages, temperature=0.55, max_tokens=650) {
  if (!process.env.SARVAM_API_KEY) return null;

  const r = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${process.env.SARVAM_API_KEY}`,
      "api-subscription-key": process.env.SARVAM_API_KEY
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature,
      max_tokens
    })
  });

  const raw = await r.text();
  if (!r.ok) throw new Error(`Sarvam HTTP ${r.status}: ${raw.slice(0,500)}`);

  let data;
  try { data = JSON.parse(raw); } catch { throw new Error(`Sarvam returned non-JSON: ${raw.slice(0,500)}`); }

  const content = extractText(data);
  if (!content) throw new Error(`Sarvam response had no message content. Raw: ${JSON.stringify(data).slice(0,1000)}`);
  return content;
}

app.get("/api/health", (_, res) => res.json({
  ok: true,
  sarvamConfigured: Boolean(process.env.SARVAM_API_KEY),
  model: MODEL
}));

app.post("/api/interview", async (req,res) => {
  const {history=[],turn=0}=req.body||{};
  if (turn >= 20) return res.json({status:"complete",question:"",options:[],companion_message:"We have enough evidence. I’m connecting the signals now."});
  if (!process.env.SARVAM_API_KEY) return res.json(fallback(turn));

  const transcript = history.map((h,i)=>`Q${i+1}: ${h.question}\nA${i+1}: ${h.answer}`).join("\n\n");
  try {
    const content = await sarvam([
      {role:"system",content:interviewSystem},
      {role:"user",content:`Turn ${turn+1}/20.\nPrevious transcript:\n${transcript || "(none)"}\n\nChoose the highest-information next question. Keep it concise. JSON only.`}
    ],0.55,520);
    const result = JSON.parse(cleanJson(content));
    return res.json({
      ...result,
      status: turn >= 19 ? "complete" : (result.status || "continue")
    });
  } catch (e) {
    console.error(e);
    return res.json(fallback(turn));
  }
});

const fallbackResult = {
  primary:{title:"AI / Machine Learning Engineer",fit:86,why:["Strong technical-building orientation","Interest in intelligent systems and experimentation","Good match for project-based learning"]},
  matches:[
    {title:"Data Analyst / Data Scientist",fit:79,why:"Strong data and problem-solving overlap",signal:"Adjacent"},
    {title:"Cybersecurity Engineer",fit:74,why:"Security and systems work can use the same analytical habits",signal:"Adjacent"},
    {title:"Full-Stack / Software Engineer",fit:72,why:"Strong transferable building and debugging foundation",signal:"Foundation"},
    {title:"Embedded / EEE-oriented Engineer",fit:61,why:"Hardware/systems interest can be tested through projects",signal:"Explore"}
  ],
  roadmap:[
    {stage:"1. Foundations",goal:"Strengthen Python, Git, Linux, SQL and core programming",skills:["Python","Git/GitHub","Linux","SQL","DSA basics"],project:"Build a data-driven CLI/web mini project",proof:"Public GitHub repo + README + tests"},
    {stage:"2. Data + ML",goal:"Move from notebooks to reproducible ML",skills:["Pandas","NumPy","statistics","scikit-learn","evaluation"],project:"Build an end-to-end ML application with real data",proof:"Deployed demo + evaluation report"},
    {stage:"3. AI Engineering",goal:"Build useful AI systems rather than isolated models",skills:["APIs","RAG concepts","LLM evaluation","backend","deployment"],project:"Ship an AI product with logging and evaluation",proof:"Live app + architecture + metrics"},
    {stage:"4. Production",goal:"Learn reliability, security and collaboration",skills:["Docker","CI/CD","testing","observability","security basics"],project:"Productionize the AI project",proof:"CI pipeline + monitoring + threat model"},
    {stage:"5. Career evidence",goal:"Turn projects into evidence employers can inspect",skills:["portfolio","technical writing","interviews","system design"],project:"Create 2-3 deep case studies",proof:"Portfolio + GitHub + demo + measurable outcomes"}
  ],
  explore:[
    {title:"AI / ML Engineer",fit:86,why:"Build intelligent systems",try:"Ship one evaluated ML/AI feature"},
    {title:"Data Analyst",fit:79,why:"Use data to drive decisions",try:"Analyze a real business dataset and present findings"},
    {title:"Cybersecurity",fit:74,why:"Investigate systems and threats",try:"Complete a web/API security lab sequence"},
    {title:"Software Engineer",fit:72,why:"Strong general engineering base",try:"Build and deploy a production-style full-stack app"},
    {title:"Embedded / EEE",fit:61,why:"Potential hardware/system pathway",try:"Build a sensor/embedded project and document it"}
  ],
  companion_message:"I’ve connected the signals. Now we can turn your interests into experiments instead of guessing."
};

app.post("/api/career-result", async (req,res)=>{
  const {history=[]}=req.body||{};
  if (!process.env.SARVAM_API_KEY) return res.json(fallbackResult);
  const transcript = history.map((h,i)=>`Q${i+1}: ${h.question}\nA${i+1}: ${h.answer}`).join("\n\n");
  try {
    const content = await sarvam([
      {role:"system",content:resultSystem},
      {role:"user",content:`Interview transcript:\n${transcript}\n\nGenerate the career map. Include 4-6 adjacent matches and a 5-stage roadmap. JSON only.`}
    ],0.45,1200);
    return res.json(JSON.parse(cleanJson(content)));
  } catch(e) {
    console.error(e);
    return res.json(fallbackResult);
  }
});

export default app;

if (process.env.VERCEL !== "1") {
  app.listen(PORT,()=>console.log(`FindMyCareer API running on http://localhost:${PORT}`));
}
