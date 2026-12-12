const subjects=[
 {id:"ADS",name:"Advanced Data Structures",code:"20MCA105",path:"ADS/README.md",type:"THEORY"},
 {id:"ASE",name:"Advanced Software Engineering",code:"Code not supplied",path:"ASE/README.md",type:"THEORY"},
 {id:"DFCA",name:"Digital Fundamentals & Computer Architecture",code:"Code not supplied",path:"DFCA/README.md",type:"THEORY"},
 {id:"MFC",name:"Mathematical Foundations for Computing",code:"Code not supplied",path:"MFC/README.md",type:"THEORY"},
 {id:"PYTHON-PROGRAMMING-LAB",name:"Python Programming Lab",code:"Code not supplied",path:"PYTHON-PROGRAMMING-LAB/README.md",type:"PRACTICAL"},
 {id:"WEB-PROGRAMMING-LAB",name:"Web Programming Lab",code:"20MCA133",path:"WEB-PROGRAMMING-LAB/README.md",type:"PRACTICAL"},
 {id:"DATA-STRUCTURES-LAB",name:"Data Structures Lab",code:"20MCA135",path:"DATA-STRUCTURES-LAB/README.md",type:"PRACTICAL"}
];
const list=document.querySelector("#subject-list"),search=document.querySelector("#search");
const welcome=document.querySelector("#welcome"),panel=document.querySelector("#syllabus"),loading=document.querySelector("#loading"),error=document.querySelector("#error");
const content=document.querySelector("#markdown-content"),source=document.querySelector("#github-file");
let active="",cache=new Map();
function renderList(query=""){
 const q=query.trim().toLowerCase();const filtered=subjects.filter(s=>(s.name+" "+s.id+" "+s.code).toLowerCase().includes(q));
 list.innerHTML=filtered.map(s=>`<button class="subject-item ${active===s.id?"active":""}" data-id="${s.id}">${s.name}<span class="code">${s.code}</span></button>`).join("");
 document.querySelector("#subject-count").textContent=String(filtered.length).padStart(2,"0");
 list.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>openSubject(b.dataset.id)));
}
async function openSubject(id){
 const subject=subjects.find(s=>s.id===id);if(!subject)return;
 active=id;renderList(search.value);welcome.classList.add("hidden");panel.classList.add("hidden");error.classList.add("hidden");loading.classList.remove("hidden");
 source.href="https://github.com/Midhun777/mca-syllabus/blob/main/"+subject.path;
 document.querySelector("#subject-type").textContent=subject.type+" · SEMESTER I";
 try{
  let markdown=cache.get(id);
  if(!markdown){const response=await fetch("https://raw.githubusercontent.com/Midhun777/mca-syllabus/main/"+subject.path);if(!response.ok)throw new Error("Fetch failed");markdown=await response.text();cache.set(id,markdown);}
  if(!window.marked)throw new Error("Markdown renderer unavailable");
  content.innerHTML=marked.parse(markdown,{gfm:true,breaks:false});
  loading.classList.add("hidden");panel.classList.remove("hidden");history.replaceState(null,"","#"+encodeURIComponent(id));
 }catch(e){loading.classList.add("hidden");error.classList.remove("hidden");}
}
search.addEventListener("input",()=>renderList(search.value));
renderList();
const initial=decodeURIComponent(location.hash.slice(1));if(subjects.some(s=>s.id===initial))openSubject(initial);