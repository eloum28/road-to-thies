"use client"
import {useEffect,useState,useRef,type ReactNode} from "react"
import {LayoutDashboard,CalendarDays,ListChecks,FolderOpen,WalletCards,BookUser,Plane,KeyRound,BriefcaseBusiness,Package,CarFront,Wrench,Sun,MoonStar,Banknote,HeartPulse,House,Landmark,ChevronLeft,ChevronRight,Search,Bell,Plus,X,Menu,CloudCheck,CloudOff,CalendarClock,CircleAlert,Clock3,CircleCheckBig,Settings,Download,Link2,Trash2,ExternalLink,Pencil,Check,CalendarPlus,Cloud,SlidersHorizontal,MapPin,type LucideIcon} from 'lucide-react'
import {createRoot} from 'react-dom/client'
import css from './move-planner.css'
import banner from './move-banner.webp'
type Group=string
type Task={id:string,title:string,date:string,time?:string,note:string,group:string,topic?:string,area?:string,after:string,follow:string,status:typeof statuses[number],unit:"CFA"|"USD",amount:number|null,links:{name:string,url:string}[],attachments?:string[]}
type Options={title:string,origin:string,destination:string,flight:string,departure:string,rate:number,horizon:number,accent:string,compact:boolean,showBanner:boolean,showCalendar:boolean,defaultGroup:string,groups:string[]}
type SettingsDraft=Options&{names:{old:string,label:string}[]}
type Plan={items:Task[],options:Options,topics:{id:string,title:string}[]}
type Edit={item:Task}|{remove:string}|{options:SettingsDraft}
type Host={save:(change:Edit)=>Plan,status:()=>string,newId:()=>string,refresh:()=>void,attachment:(id:string,index:number)=>void,leave:()=>void,backup:()=>void}
const defaultGroups:string[]=["Passports & IDs","Travel","Apartment exit","Office transition","SenCargo shipments","Vehicles","Home repairs","Solar planning","Hajj","Finances","Healthcare","Life in Thiès","US ties"]
const statuses=["Open","Waiting","Complete"] as const
function blank(date:string,group:Group="Travel"):Task{
 return {id:"",group,status:"Open",date,title:"",note:"",follow:"",after:"",amount:null,unit:"CFA",links:[]}
}
function formatDay(d:Date){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")}
function add(d:string,n:number){let date=new Date(d+"T12:00:00");date.setDate(date.getDate()+n);return formatDay(date)}
function display(day:string,opts:Intl.DateTimeFormatOptions={month:"short",day:"numeric",year:"numeric"}){return new Date(day+"T12:00:00").toLocaleDateString("en-US",opts)}
function statusChange(t:Task,status:Task["status"]):Task{
 return {...t,status,after:status==="Open"?"":t.after}
}


const icons=[BookUser,Plane,KeyRound,BriefcaseBusiness,Package,CarFront,Wrench,Sun,MoonStar,Banknote,HeartPulse,House,Landmark]
const menu=["Dashboard","Calendar","All tasks","Documents","Costs"]
const navIcons=[LayoutDashboard,CalendarDays,ListChecks,FolderOpen,WalletCards]

const byDate=(a:Task,b:Task)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title)
function money(n:number,unit:string){
 return unit==="CFA"?Math.round(n).toLocaleString("en-US")+" CFA":n.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:0,maximumFractionDigits:2})
}
function cfa(t:Task,rate:number){return (t.amount||0)*(t.unit==="USD"?rate:1)}
function download(name:string,content:string,type:string){
 const a=document.createElement("a"), url=URL.createObjectURL(new Blob([content],{type}))
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function calendarFile(t:Task){
 const day=(d:string)=>d.replaceAll("-","")
 const esc=(s:string)=>s.replace(/\\/g,"\\\\").replace(/([;,])/g,"\\$1").replace(/\r?\n/g,"\\n")
 const stamp=new Date().toISOString().replace(/[-:]/g,"").split(".")[0]+"Z"
 const event=(date:string,prefix:string)=>["BEGIN:VEVENT","UID:"+prefix.replaceAll(" ","")+t.id+"@road-to-thies","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+day(date),"DTEND;VALUE=DATE:"+day(add(date,1)),"SUMMARY:"+esc(prefix+t.title),"DESCRIPTION:"+esc(t.group),"BEGIN:VALARM","TRIGGER:PT9H","ACTION:DISPLAY","DESCRIPTION:"+esc(t.title),"END:VALARM","END:VEVENT"]
 download("Road-to-Thies.ics",["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Road to Thies//Readiness//EN",...event(t.date,""),...(t.follow&&t.follow!==t.date?event(t.follow,"Reminder - "):[]),"END:VCALENDAR",""].join("\r\n"),"text/calendar")
}
function GroupLabel({group}:{group:Group}){const Icon=icons[defaultGroups.indexOf(group)]||FolderOpen;return <span className="groupLabel"><Icon size={15}/>{group}</span>}
function Modal({title,children,close}:{title:string,children:ReactNode,close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[])
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();close()}} aria-label={title}><header><h2>{title}</h2><button aria-label="Close" className="icon" onClick={close}><X size={21}/></button></header>{children}</dialog>
}
function Calendar({month,setMonth,today,items,choose,selected,large=false}:{month:string,setMonth:(s:string)=>void,today:string,items:Task[],choose:(s:string)=>void,selected:string,large?:boolean}){
 const date=new Date(month+"-01T12:00:00"),start=add(month+"-01",-date.getDay())
 const count=Math.ceil((date.getDay()+new Date(date.getFullYear(),date.getMonth()+1,0).getDate())/7)*7
 const shift=(n:number)=>{const m=formatDay(new Date(date.getFullYear(),date.getMonth()+n,1)).slice(0,7);if(m>="2026-12"&&m<="2099-12")setMonth(m)}
 return <div className={"cal"+(large?" large":"")}><div className="month"><h2>{display(month+"-01",{month:"long",year:"numeric"})}</h2><div className="row">
 {large&&<><input aria-label="Jump to month" type="month" min="2026-12" max="2099-12" value={month} onChange={e=>{if(e.target.validity.valid&&e.target.value)setMonth(e.target.value)}}/><button className="soft" onClick={()=>{setMonth(today.slice(0,7));choose(today)}}>Today</button></>}
 <button className="icon" aria-label="Previous month" onClick={()=>shift(-1)}><ChevronLeft size={19}/></button><button className="icon" aria-label="Next month" onClick={()=>shift(1)}><ChevronRight size={19}/></button></div></div>
 <div className="days">{["Su","Mo","Tu","We","Th","Fr","Sa"].map(w=><b key={w}>{w}</b>)}
 {Array.from({length:count},(_,i)=>{
 const d=add(start,i),list=items.filter(t=>t.date===d||(t.follow===d&&t.status!=="Complete")),colors=Array.from(new Set(list.map(t=>t.status==="Complete"?"green":d<today?"red":t.status==="Waiting"?"orange":"blue")))
 return <button key={d} disabled={d<"2026-12-24"||d>"2099-12-31"} aria-label={display(d)+" · "+list.length+" scheduled"} onClick={()=>choose(d)} className={[(d===today?"now":""),(d===selected?"selected":""),(!d.startsWith(month)?"muted":"")].join(" ")}><span>{Number(d.slice(8))}</span><div className="dots">{colors.map(c=><i key={c} className={c}/>)}</div>
 {large&&<div className="events">{list.slice(0,2).map(t=><small key={t.id} className={t.status==="Complete"?"green":d<today?"red":t.status==="Waiting"?"orange":"blue"}>{t.date!==d?"Reminder · ":""}{t.title}</small>)}{list.length>2&&<small>+{list.length-2} more</small>}</div>}</button>
 })}</div></div>
}
function Page({api,plan,sync,saveChange}:{api:Host,plan:Plan,sync:string,saveChange:(change:Edit)=>void}){
 const groups=plan.options.groups,soon="Next "+plan.options.horizon+" days",busy=false,refresh=api.refresh
 const allFilters=["All statuses","Open","Waiting","Complete","Overdue",soon,"Needs attention"]
 const [error,setError]=useState(""),searchBox=useRef<HTMLInputElement>(null)
 const [today,setToday]=useState(formatDay(new Date())),[month,setMonth]=useState(today.slice(0,7)),[selected,select]=useState("")
 const [view,setView]=useState("Checklist"),[drawer,showDrawer]=useState(false),[filter,setFilter]=useState(allFilters[0]),[group,setGroup]=useState(""),[query,search]=useState(""),[tab,setTab]=useState("Up next")
 const [limit,setLimit]=useState(5),[undo,setUndo]=useState<Task|null>(null)
 const simple=view==="Checklist"
 const [draft,setDraft]=useState<Task|null>(null),[opts,setOpts]=useState<SettingsDraft|null>(null),[modified,mark]=useState(false)

 useEffect(()=>{
  const timer=setInterval(()=>setToday(formatDay(new Date())),20000)
  function key(e:KeyboardEvent){
   if(!simple&&e.key==="/"&&!e.defaultPrevented&&!draft&&!opts&&!(e.composedPath()[0] as Element)?.matches?.("input,textarea,select,[contenteditable]")){e.preventDefault();searchBox.current?.focus()}
   if(e.key==="Escape")showDrawer(false)
  }
  window.addEventListener("keydown",key)
  return ()=>{clearInterval(timer);window.removeEventListener("keydown",key)}
 },[!!draft,!!opts,simple])
 useEffect(()=>{if(group&&!groups.includes(group))setGroup("");if(!allFilters.includes(filter))setFilter(allFilters[0])},[plan])
 const base=useRef<string|undefined>("")
 function open(t:Task){base.current=JSON.stringify(plan.items.find(x=>x.id===t.id));setDraft(t);setError("");mark(false)}
 function options(){base.current=JSON.stringify(plan.options);setOpts({...plan.options,names:groups.map(old=>({old,label:old}))});showDrawer(false);setError("");mark(false)}
 function setting(p:Partial<SettingsDraft>){setOpts({...opts!,...p});mark(true)}
 function reorder(i:number,j:number){const names=[...opts!.names];names.splice(j,0,...names.splice(i,1));setting({names})}
 function close(){if(modified&&!confirm("Discard unsaved changes?"))return;setDraft(null);setOpts(null);setError("");mark(false)}
 function patch(p:Partial<Task>){setDraft({...draft!,...p});mark(true)}
 function go(name:string,filterBy=allFilters[0],category=""){setLimit(5);setUndo(null);setView(name);setFilter(filterBy);setGroup(category);showDrawer(false);search("");select("");setMonth(today.slice(0,7));setTab("Up next");setError("");window.scrollTo(0,0)}
 function choose(d:string){go("Calendar");select(d);setMonth(d.slice(0,7))}

 function save(change:Edit){
  const current=draft?plan.items.find(t=>t.id===draft.id):plan.options
  if((draft||opts)&&base.current!==JSON.stringify(current)){setError("This entry changed on another device. Copy your draft before reopening the latest version.");return}
  try{saveChange(change);setDraft(null);setOpts(null);mark(false);setError("");return true}
  catch(e){setError(e instanceof Error?e.message:"Could not save. Try again.");return false}
 }
 const {rate,departure}=plan.options,items=[...plan.items].sort(byDate)
 const pending=items.filter(t=>t.status!=="Complete"),overdue=pending.filter(t=>t.date<today),upcoming=pending.filter(t=>t.date>=today),week=upcoming.filter(t=>t.date<add(today,plan.options.horizon)),waiting=pending.filter(t=>t.status==="Waiting"),complete=items.length-pending.length,pct=Math.round(complete*100/(items.length||1))
 const reminders=pending.filter(t=>t.follow).sort((a,b)=>a.follow.localeCompare(b.follow))
 const attention=pending.filter(t=>t.date<=today||t.status==="Waiting"||t.follow&&t.follow<=today)
 const alerts=pending.filter(t=>t.date<=today||t.follow&&t.follow<=today)
 const days=Math.round((Date.parse(departure)-Date.parse(today))/86400000)
 const stats:[string,number,string,LucideIcon][]=[[soon,week.length,"blue",CalendarClock],["Overdue",overdue.length,"red",CircleAlert],["Waiting",waiting.length,"orange",Clock3],["Complete",complete,"green",CircleCheckBig]]
 const home=view==="Dashboard",calendar=view==="Calendar",docs=view==="Documents",costs=view==="Costs",notes=view==="Reminders"
 const filtered=items.filter(t=>(!group||t.group===group)&&(!query||[t.title,t.note,t.group,t.date,t.area,...t.links.map(l=>l.name)].join(" ").toLowerCase().includes(query.trim().toLowerCase()))&&(filter===allFilters[0]||t.status===filter||filter==="Overdue"&&overdue.includes(t)||filter===soon&&week.includes(t)||filter==="Needs attention"&&attention.includes(t)))
 const visible=filtered.filter(t=>docs?t.links.length||t.attachments?.length:costs?t.amount!==null:calendar?(selected?t.date===selected||t.follow===selected&&t.status!=="Complete":t.date.startsWith(month)||t.status!=="Complete"&&t.follow.startsWith(month)):true)
 function create(){const t=blank(selected||(calendar&&!today.startsWith(month)?month==="2026-12"?"2026-12-24":month+"-01":today),group||plan.options.defaultGroup);open({...t,id:api.newId(),status:filter==="Waiting"?"Waiting":"Open",links:docs?[{name:"",url:""}]:[]})}
 function list(tasks:Task[],rem=false,empty="No tasks to show."){
 return tasks.length?<div className="list">{tasks.map(t=>{
  const d=rem||notes&&t.follow&&t.follow<=today&&t.date>today||calendar&&selected===t.follow&&t.date!==selected?t.follow:t.date
  const late=d<today&&t.status!=="Complete"
  return <div className="taskRow" key={t.id}>
  <button className="taskMain" onClick={()=>open(t)}>
   <span className={"dateTile"+(late?" late":d===today?" current":"")}><small>{display(d,{month:"short"})}</small><strong>{Number(d.slice(8))}</strong></span>
   <span className="summary"><b>{t.title}</b><span className="taskSub"><GroupLabel group={t.group}/>{t.time&&d===t.date&&<span>{t.time}</span>}{d===today&&<em>Today</em>}{!home&&<span>{display(d)}</span>}{!home&&late&&<em className="late">Overdue</em>}{t.follow&&t.status!=="Complete"&&<Bell size={14} aria-label="Has reminder"/>}{d!==t.date&&<em>Reminder</em>}{home&&d.slice(0,4)!==today.slice(0,4)&&<span>{d.slice(0,4)}</span>}{t.links.length>0&&<Link2 size={14}/>}</span></span>
  </button>
  {costs&&<button className="price" onClick={()=>open(t)}><strong>{money(cfa(t,rate),"CFA")}</strong><small>{money(cfa(t,rate)/rate,"USD")}</small></button>}
  <label className={"pill "+t.status}><span>{t.status}</span><select disabled={busy} aria-label={"Status for "+t.title} value={t.status} onChange={e=>save({item:statusChange(t,e.target.value as Task["status"])})}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
  <button className="icon detail" aria-label={"Edit "+t.title} onClick={()=>open(t)}><ChevronRight size={17}/></button>
  {docs&&<div className="docLinks">{t.links.map((l,i)=><a key={i} href={l.url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>{l.name||l.url}</a>)}{t.attachments?.map((name,i)=><button className="link" key={i} onClick={()=>api.attachment(t.id,i)}><Download size={15}/>{name}</button>)}</div>}
  </div>})}</div>:<div className="empty"><CircleCheckBig size={25}/>{empty}</div>
 }
 const total=visible.reduce((sum,t)=>sum+cfa(t,rate),0)
 const tabs:Record<string,Task[]>={"Up next":upcoming,"Overdue":overdue,"Waiting":waiting}
 const syncIcon=sync==="Synced to cloud"?<CloudCheck/>:sync==="Retry sync"?<CloudOff/>:<Cloud/>
 const filterTools=<div className="tools"><SlidersHorizontal size={17}/><select value={group} aria-label="Filter by group" onChange={e=>setGroup(e.target.value)}><option value="">All groups</option>{groups.map(s=><option key={s}>{s}</option>)}</select><select aria-label="Filter by status" value={filter} onChange={e=>setFilter(e.target.value)}>{allFilters.map(s=><option key={s}>{s}</option>)}</select></div>
 // Derive the short list from the same tasks, including earlier reminders.
 function nextDate(t:Task){return t.date>today&&t.follow&&t.follow<t.date?t.follow:t.date}
 function when(t:Task){
  const d=nextDate(t)
  const label=d===today?"Today":d===add(today,1)?"Tomorrow":display(d,{month:"short",day:"numeric",...(d.slice(0,4)!==today.slice(0,4)?{year:"numeric"}:{})})
  return (d!==t.date?"Reminder · ":"")+(d<today?"Overdue · ":"")+label
 }
 const queue=simple?pending.filter(t=>!group||group===t.group).sort((a,b)=>nextDate(a).localeCompare(nextDate(b))||byDate(a,b)):[]
 const recentlyDone=undo&&items.find(t=>t.id===undo.id&&t.status==="Complete")
 const warning=<>
  {error&&!draft&&!opts&&<div role="alert" className="error">{error}</div>}
  {(/unavailable|offline|two versions/i.test(sync))&&<button className="error" onClick={refresh}>{sync} · Tap to review</button>}
 </>
 return <div className={"shell "+(plan.options.compact?"compact":"")} data-accent={plan.options.accent}>
 {simple?<main className="checklist">
  <div className={"checkTitle"+(plan.options.showBanner?" scenic":"")}><h1>{plan.options.title}</h1></div>
  {warning}
  <section aria-label="Move checklist">
   <header>
    <h2>Up next</h2>
    <select value={group} aria-label="Task group filter" onChange={e=>{setGroup(e.target.value);setLimit(5);setUndo(null)}}>
     <option value="">All groups</option>{groups.map(g=><option key={g}>{g}</option>)}
    </select>
    <button className="primary" onClick={create}><Plus size={18}/>Add task</button>
   </header>
   {queue.slice(0,limit).map(t=><div className="checkRow" key={t.id}>
    <button className="tick" aria-label={"Complete "+t.title} onClick={()=>{if(save({item:statusChange(t,"Complete")}))setUndo(t)}}><span><Check size={16}/></span></button>
    <button className="checkName" onClick={()=>open(t)}>
     <span>{t.title}</span>
     <small className={nextDate(t)<today?"behind":""}>{t.status==="Waiting"?"Waiting · ":""}{when(t)}</small>
    </button>
   </div>)}
   {!queue.length&&<p className="nothing">Nothing left on this list.</p>}
   {recentlyDone&&<div role="status" className="justDone"><Check size={17}/><span>{recentlyDone.title}</span>
    <button className="link" onClick={()=>{
     // Reopen the latest copy without overwriting edits made in another tab.
     if(save({item:{...recentlyDone,status:undo.status}}))setUndo(null)
    }}>Undo</button></div>}
   <div className="checkFoot">
    {queue.length>limit?<button className="link" onClick={()=>setLimit(n=>n+5)}>Show more</button>:limit>5?<button className="link" onClick={()=>setLimit(5)}>Show less</button>:null}
    <button onClick={()=>go(group?"All tasks":"Dashboard",allFilters[0],group)}>Full planner <ChevronRight size={16}/></button>
   </div>
  </section>
 </main>:<>
 {drawer&&<button className="backdrop" aria-label="Close navigation" onClick={()=>showDrawer(false)}/>}
 <aside className={drawer?"shown":""}>
 <button className="brand" onClick={api.leave} title="Back to Notebook"><img src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0MCA0MCI+PHJlY3Qgd2lkdGg9IjQwIiBoZWlnaHQ9IjQwIiByeD0iMTIiIGZpbGw9IiMzMzZjZmYiLz48cGF0aCBmaWxsPSJ3aGl0ZSIgZD0iTTcgMjAgMzIgNyAyMiAzM2wtNC0xMCA4LTEwLTExIDl6Ii8+PC9zdmc+Cg==" alt=""/>Notebook <ChevronLeft size={17}/></button>
 <nav>{menu.map((name,i)=>{const Icon=navIcons[i];return <button key={name} className={view===name&&!(group&&view==="All tasks")?"active":""} onClick={()=>go(name)}><Icon/>{name}</button>})}
 <h3>Task groups</h3>
 {groups.map((name,i)=>{const Icon=icons[defaultGroups.indexOf(name)]||FolderOpen;return <button className={"category "+(group===name?"active":"")} onClick={()=>go("All tasks",allFilters[0],name)} key={name}><Icon/>{name}<small>{items.filter(t=>t.group===name).length}</small></button>})}</nav>
 <div className="sideFoot"><button onClick={options}><Settings/>Settings</button><div className="profile"><span>TM</span><div><b>TM Home</b><button onClick={refresh}>{syncIcon}{sync}</button></div></div></div>
 </aside>
 <main>
 <div className="top"><button aria-label="Open navigation" className="icon mobile" onClick={()=>showDrawer(true)}><Menu/></button><h1>{group&&view==="All tasks"?group:view}</h1>
 <button className="link toList" aria-label="Simple checklist" title="Simple checklist" onClick={()=>go("Checklist")}><ListChecks size={20}/><span>Simple checklist</span></button>
 <div className="search"><Search size={18}/><input ref={searchBox} placeholder="Search tasks..." aria-label="Search tasks" value={query} onChange={e=>{if(view!=="All tasks"||group||filter!==allFilters[0])go("All tasks");search(e.target.value)}}/>{query?<button aria-label="Clear search" onClick={()=>search("")}><X size={16}/></button>:<kbd>/</kbd>}</div>
 <button className="icon" aria-label="Settings" title="Customize planner" onClick={options}><Settings size={21}/></button><button aria-label="Reminders" className="icon bell" onClick={()=>go("Reminders")}><Bell size={21}/>{!!alerts.length&&<i/>}</button><button className="primary" aria-label="Add task" onClick={create}><Plus size={19}/><span>Add task</span></button></div>
 <div className="workspace">
 {warning}
 {home?<>{plan.options.showBanner&&<section className="hero">
 <svg className="planeTrack" viewBox="0 0 225 105" aria-hidden="true"><path d="M2 87C52 95 120 53 95 36C69 19 53 91 130 60Q152 52 177 29" stroke="currentColor" strokeWidth="1.8" strokeDasharray="5 5" fill="none"/><path fill="currentColor" d="M179 20l19-1 13-11q4-3 7-1 2 3-2 7l-13 11-4 20-5 4-1-19-10 6-2 6-3 2-2-9-8-4 3-2 7 1 11-7-15 1z" /></svg>
 <div className="heroText"><div className="route"><MapPin size={16}/> {plan.options.origin} <span>····</span><Plane size={17}/><span>····</span> {plan.options.destination}</div>
 <h2>{plan.options.title} <svg viewBox="0 0 36 24" aria-label="Senegal flag"><rect width="12" height="24" fill="#08834e"/><rect x="12" width="12" height="24" fill="#ffcf29"/><rect x="24" width="12" height="24" fill="#e63946"/><path d="M18 6.8l1.3 3.6h3.8l-3.1 2.3 1.2 3.7-3.2-2.2-3.2 2.2 1.2-3.7-3.1-2.3h3.8z" fill="#07834c"/></svg></h2>
 <button className="target" onClick={options}><CalendarDays size={17}/>{!departure?"Set departure":display(departure,{month:"long",day:"numeric",year:"numeric"})}<i/> <strong>{!departure?"":days>0?days+" days to go":days===0?"Moving day":-days+" days since move"}</strong><Pencil size={14}/></button>
 <div className="progress"><span>Overall readiness</span><b>{pct}%</b><progress max={items.length||1} value={complete}/></div></div></section>}
 <div className="stats">{stats.map(([title,num,color,Icon])=><button className="card stat" key={title} onClick={()=>go("All tasks",title)}><span className={"statIcon "+color}><Icon size={24}/></span><span><small>{title}</small><strong>{num}</strong></span></button>)}</div>
 <div className="grid">
 <section className="card agenda"><header><h2>Task overview</h2><button className="link" onClick={()=>go("All tasks",tab==="Up next"?allFilters[0]:tab)}>View all tasks</button></header>
 <div className="tabs">{Object.keys(tabs).map(s=><button key={s} className={tab===s?"on":""} onClick={()=>setTab(s)}>{s}</button>)}</div>
 {list(tabs[tab].slice(0,6),false,tab==="Up next"?"No upcoming tasks.":tab==="Waiting"?"No tasks are waiting.":"You’re all caught up.")}</section>
 <div className="rightCol">{plan.options.showCalendar&&<section className="card"><Calendar {...{month,setMonth,today,items,choose,selected}}/><button className="link full" onClick={()=>{const m=month;go("Calendar");setMonth(m)}}>View full calendar</button></section>}
 <section className="card needs"><header><h2>Needs attention</h2><Bell size={18}/></header>
 <button onClick={()=>go("Reminders")}><span>Due today or overdue</span><b>{alerts.length}</b><ChevronRight/></button>
 <button onClick={()=>go("All tasks","Waiting")}><span>Waiting on a next step</span><b>{waiting.length}</b><ChevronRight/></button>
 <button onClick={()=>go("All tasks","Needs attention")}><span>All needing attention</span><b>{attention.length}</b><ChevronRight/></button></section></div></div>
 </>:notes?<><section className="card"><header><h2>Due now & overdue ({alerts.length})</h2></header>{list(alerts,false,"No reminders or tasks due today.")}</section>
 <section className="card"><header><h2>Scheduled reminders</h2></header><p className="intro">Reminders appear here on the selected day. Open a task to add an alert to your device calendar.</p>{list(reminders,true,"Set a reminder date when editing a task.")}</section></>:<>
 {calendar&&<section className="card"><Calendar {...{month,setMonth:(m:string)=>{setMonth(m);select("")},today,items:filtered,choose:(d:string)=>{select(selected===d?"":d);setMonth(d.slice(0,7))},selected}} large/></section>}
 {costs&&<section className="card totals"><div><small>Planned costs · {visible.length} tasks</small><h2>{money(total,"CFA")}</h2><b>{money(total/rate,"USD")}</b></div><button className="soft" onClick={options}>$1 = {rate} CFA <Pencil size={14}/></button></section>}
 <section className="card wide"><header><h2>{selected?display(selected):calendar?"Month agenda":docs?"Document links":costs?"Cost breakdown":query?"Search results":"Tasks"} <span className="count">{visible.length}</span></h2>{filterTools}</header>
 {docs&&<p className="intro">Add links to a task to keep its documents here.</p>}
 {list(visible,false,docs?"No document links yet. Open a task to attach one.":costs?"No costs for these filters.":selected?"Nothing scheduled. Add a task for this date.":"No matching tasks.")}</section></>}
 </div></main></>}
 {draft&&<Modal title={items.some(t=>t.id===draft.id)?"Edit task":"Add task"} close={close}><form onSubmit={e=>{e.preventDefault();save({item:draft})}}>
 <div className="fields">
 <label>Task name<input required maxLength={160} placeholder="What needs to happen?" value={draft.title} onChange={e=>patch({title:e.target.value})}/></label>
 <div className="pair"><label>Task group<select value={draft.group} onChange={e=>patch({group:e.target.value as Group})}>{groups.map(g=><option key={g}>{g}</option>)}</select></label>
 <label>Status<select value={draft.status} onChange={e=>patch(statusChange(draft,e.target.value as Task["status"]))}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label></div>
 {(draft.status==="Waiting"||draft.after)&&<label>Waiting for<select value={draft.after} onChange={e=>patch({after:e.target.value})}><option value="">No prerequisite</option>{items.filter(t=>t.id!==draft.id&&(t.status!=="Complete"||draft.after===t.id)).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
 <label>Due date<input required type="date" min="2026-12-24" max="2099-12-31" value={draft.date} onChange={e=>patch({date:e.target.value})}/></label>
 <details className="moreFields" open={!simple || undefined}><summary>More details</summary><div className="extraFields">
 <label>Reminder date<input type="date" min="2026-12-24" max="2099-12-31" value={draft.follow} onChange={e=>patch({follow:e.target.value})}/></label>
 <div className="pair"><label>Time<input type="time" value={draft.time||""} onChange={e=>patch({time:e.target.value})}/></label>
 <label>Notebook topic<select value={draft.topic||""} onChange={e=>patch({topic:e.target.value})}><option value="">None</option>{plan.topics.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label></div>
 {draft.attachments?.map((name,i)=><button type="button" className="link" key={i} onClick={()=>api.attachment(draft.id,i)}><Download size={16}/>{name}</button>)}
 <div className="helper">Reminders appear in TM Home.  <button type="button" className="link" disabled={!draft.title.trim()||!draft.date} onClick={()=>calendarFile(draft)}><CalendarPlus size={15}/>Export to device calendar</button></div>
 <label>Notes<textarea value={draft.note} rows={4} maxLength={20000} placeholder="Details, decisions or follow-ups" onChange={e=>patch({note:e.target.value})}/></label>
 <div className="pair"><label>Planned cost<div className="moneyInput"><input type="number" min="0" step=".01" max="10000000000000" placeholder="0" value={draft.amount??""} onChange={e=>patch({amount:e.target.value===""?null:Number(e.target.value)})}/><select aria-label="Currency" value={draft.unit} onChange={e=>patch({unit:e.target.value as Task["unit"]})}><option>CFA</option><option>USD</option></select></div></label>
 <label>Equivalent<output>{money(draft.unit==="CFA"?(draft.amount||0)/rate:(draft.amount||0)*rate,draft.unit==="CFA"?"USD":"CFA")}</output></label></div>
 <div className="documents"><b>Document links</b><button type="button" className="link" disabled={draft.links.length>=30} onClick={()=>patch({links:[...draft.links,{name:"",url:""}]})}><Plus size={16}/>Add link</button></div>
 {draft.links.map((l,i)=><div className="document" key={i}>
 <input aria-label="Link label" maxLength={200} placeholder="Label" value={l.name} onChange={e=>patch({links:draft.links.map((x,j)=>i===j?{...x,name:e.target.value}:x)})}/>
 <input aria-label="Document address" type="url" required pattern="https?://.+" maxLength={4096} placeholder="https://" value={l.url} onChange={e=>patch({links:draft.links.map((x,j)=>i===j?{...x,url:e.target.value}:x)})}/>
 {/^https?:\/\//i.test(l.url)&&<a aria-label="Open link" href={l.url} target="_blank" rel="noreferrer"><ExternalLink size={18}/></a>}<button type="button" className="icon" aria-label="Remove link" onClick={()=>patch({links:draft.links.filter((_,j)=>i!==j)})}><Trash2 size={17}/></button></div>)}
 </div></details></div>
 <footer>{items.some(t=>t.id===draft.id)&&<button type="button" className="danger" aria-label="Delete task" onClick={()=>{if(confirm("Delete this task, its notes, links, costs and attachments from the planner and Calendar on all devices? Tasks waiting for it will be unlinked."))save({remove:draft.id})}}><Trash2 size={18}/></button>}{error&&<div className="error" role="alert">{error}</div>}<button type="button" className="soft" onClick={close}>Cancel</button><button className="primary" disabled={busy}><Check size={17}/>{busy?"Saving…":"Save task"}</button></footer>
 </form></Modal>}
 {opts&&<Modal title="Move settings" close={close}><form onSubmit={e=>{e.preventDefault();save({options:opts})}}><div className="fields">
 <label>Planner title<input required maxLength={42} value={opts.title} onChange={e=>setting({title:e.target.value})}/></label>
 <div className="pair"><label>From<input maxLength={45} value={opts.origin} onChange={e=>setting({origin:e.target.value})}/></label>
 <label>To<input required maxLength={45} value={opts.destination} onChange={e=>setting({destination:e.target.value})}/></label></div>
 <label>Departure task<select value={opts.flight} onChange={e=>setting({flight:e.target.value,departure:items.find(t=>t.id===e.target.value)?.date||opts.departure})}><option value="">Independent target date</option>{items.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
 <div className="pair"><label>Target departure<input required={!!opts.flight} type="date" min="2026-12-24" max="2099-12-31" value={opts.departure} onChange={e=>setting({departure:e.target.value})}/></label>
 <label>CFA per US dollar<input required type="number" min=".01" step=".01" max="1000000" value={opts.rate||""} onChange={e=>setting({rate:Number(e.target.value)})}/></label></div>
 <p>{opts.flight?"Changing the date also updates the selected task. ":""}Each cost keeps its original currency.</p>
 <h2>Dashboard</h2>
 <div className="pair"><label>Look ahead<select value={opts.horizon} onChange={e=>setting({horizon:Number(e.target.value)})}>{[3,7,14,30,60].map(n=><option key={n} value={n}>{n} days</option>)}</select></label>
 <label>Color<select value={opts.accent} onChange={e=>setting({accent:e.target.value})}>{["Blue","Forest","Plum","Clay"].map(c=><option key={c} value={c.toLowerCase()}>{c}</option>)}</select></label></div>
 <div className="checks">{(["showBanner","showCalendar","compact"] as const).map((key,i)=><label key={key}><input type="checkbox" checked={opts[key]} onChange={e=>setting({[key]:e.target.checked})}/>{["Banner","Mini calendar","Compact rows"][i]}</label>)}</div>
 <h2>Task groups</h2>
 <label>Default for new tasks<select value={opts.defaultGroup} onChange={e=>setting({defaultGroup:e.target.value})}>{opts.names.map(({label},i)=><option key={i} value={label.trim()}>{label}</option>)}</select></label>
 <p>Rename or reorder groups here. Only empty groups can be removed.</p>
 <div className="groupRows">{opts.names.map(({old,label},i)=><div className="row" key={i}>
 <input required aria-label={"Group "+(i+1)} maxLength={80} value={label} onChange={e=>setting({names:opts.names.map((n,j)=>i===j?{old,label:e.target.value}:n),defaultGroup:opts.defaultGroup===label.trim()?e.target.value.trim():opts.defaultGroup})}/>
 <button className="icon" type="button" aria-label={"Move up "+label} disabled={!i} onClick={()=>reorder(i,i-1)}>↑</button>
 <button className="icon" type="button" aria-label={"Move down "+label} disabled={i===opts.names.length-1} onClick={()=>reorder(i,i+1)}>↓</button>
 <button className="icon" type="button" aria-label={"Remove "+label} disabled={opts.names.length===1||items.some(t=>t.group===old)} onClick={()=>{const names=opts.names.filter((n,j)=>j!==i);setting({names,defaultGroup:opts.defaultGroup===label.trim()?names[0].label.trim():opts.defaultGroup})}}><Trash2 size={16}/></button>
 </div>)}</div>
 <button className="soft" type="button" onClick={()=>setting({names:[...opts.names,{old:"",label:""}]})}><Plus size={16}/>Add group</button>
 <h2>Backup</h2><p>Includes your full TM Home plan, notebook and calendar. Store this private copy securely.</p>
 <button className="soft" type="button" onClick={api.backup}><Download size={17}/>Download backup</button>
 </div><footer>{error&&<div className="error" role="alert">{error}</div>}<button type="button" className="soft" onClick={close}>Cancel</button><button className="primary" disabled={busy}>Save changes</button></footer></form></Modal>}
 </div>
}

function mountMoveUI(host:HTMLElement,api:Host,initial:Plan){
 const shadow=host.attachShadow({mode:"open"}),style=document.createElement("style"),mount=document.createElement("div")
 style.textContent=css
 host.style.setProperty("--scene","url("+banner+")")
 shadow.append(style,mount)
 const header=document.getElementById("tmHeader")
 const measure=()=>host.style.setProperty("--tm-height",Math.max(0,header?.getBoundingClientRect().bottom||0)+"px")
 const observer=new ResizeObserver(measure)
 if(header)observer.observe(header)
 measure()
 window.addEventListener("scroll",measure,{passive:true})
 const root=createRoot(mount)
 let plan=initial,sync=api.status()
 function render(){root.render(<Page api={api} plan={plan} sync={sync} saveChange={change=>{plan=api.save(change);sync=api.status();render()}}/>)}
 render()
 return {
  refresh(p:Plan,s:string){plan=p;sync=s;render()},
  status(s:string){if(s!==sync){sync=s;render()}},
  editing(){return !!shadow.querySelector("dialog[open]")},
  unmount(){observer.disconnect();window.removeEventListener("scroll",measure);root.unmount()}
 }
}
Object.assign(window,{mountMoveUI})
