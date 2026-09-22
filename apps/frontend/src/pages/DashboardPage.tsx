import { CalendarPlus, ChevronDown, HeartPulse, MapPin, Radio, Stethoscope, UserRound, UsersRound } from 'lucide-react';
import { useEffect, useMemo, useState, type DragEvent } from 'react';
import type { UnitStatus } from '@witch-town/shared';
import { PageTitle } from '../components/PageTitle';
import { useDemoData, type DemoEmployee, type DemoUnit } from '../contexts/DemoDataContext';

const statusLabels:Record<UnitStatus,string>={ready:'Einsatzbereit',mission:'Im Einsatz',pause:'Pause',free:'Frei',unavailable:'Nicht verfügbar'};

function StatusPill({status}:{status:UnitStatus}){return <span className={`status-pill ${status}`}><i/>{statusLabels[status]}</span>;}

function CrewMember({member,index}:{member:DemoEmployee;index:number}){
  return <button className="crew-member" draggable onDragStart={(event)=>event.dataTransfer.setData('employeeId',member.id)}><span className="avatar">{member.name.split(' ').map(part=>part[0]).join('').slice(0,2)}</span><span><strong>{member.name}</strong><small>{member.rank} · {member.species}</small></span><span className="slot">{index+1}</span></button>;
}

function UnitCard({unit,onDrop}:{unit:DemoUnit;onDrop:(employeeId:string)=>void}){
  const {employees}=useDemoData();
  const crew=unit.crewIds.map(id=>employees.find(employee=>employee.id===id)).filter((employee):employee is DemoEmployee=>Boolean(employee));
  const receive=(event:DragEvent)=>{event.preventDefault();const employeeId=event.dataTransfer.getData('employeeId');if(employeeId)onDrop(employeeId);};
  return <article className={`unit-card ${unit.zone}`} onDragOver={event=>event.preventDefault()} onDrop={receive}>
    <div className="unit-card__head"><div><span className="eyebrow">{unit.kind}</span><h3>{unit.label}</h3></div><button className="icon-button" aria-label={`${unit.label} öffnen`}><ChevronDown size={18}/></button></div>
    <div className="unit-meta"><StatusPill status={unit.status}/><span><Radio size={15}/>Funk {unit.channel}</span>{unit.room&&<span><MapPin size={15}/>{unit.room}</span>}</div>
    <div className="crew-list">{Array.from({length:unit.capacity},(_,slot)=>crew[slot]?<CrewMember key={crew[slot].id} member={crew[slot]} index={slot}/>:<div className="empty-slot" key={slot}><span>+</span>Hierher ziehen oder auswählen</div>)}</div>
  </article>;
}

export function DashboardPage(){
  const {employees,units,assign}=useDemoData();const [zone,setZone]=useState<'all'|'city'|'sandy'>('all');const [mode,setMode]=useState('Normalbetrieb');
  const assigned=new Set(units.flatMap(unit=>unit.crewIds));const waiting=employees.filter(employee=>employee.inDuty&&!assigned.has(employee.id));const visible=zone==='all'?units:units.filter(unit=>unit.zone===zone);
  const active=employees.filter(employee=>employee.inDuty).length;const onMission=units.filter(unit=>unit.status==='mission').length;
  const groups=useMemo(()=>[{label:'Außendienst City',items:visible.filter(u=>u.kind==='Außendienst'&&u.zone==='city')},{label:'Außendienst Sandy Shores',items:visible.filter(u=>u.kind==='Außendienst'&&u.zone==='sandy')},{label:'Innendienst & Psychologie',items:visible.filter(u=>u.kind!=='Außendienst')}].filter(group=>group.items.length),[visible]);
  useEffect(()=>{
    const context=document.modelContext;if(!context?.registerTool)return;const lifecycle=new AbortController();
    const registration=context.registerTool({name:'assign_employee_to_unit',title:'Mitarbeiter zuteilen',description:'Teilt einen im Dienst befindlichen Mitarbeiter einer aktiven MD-Einheit zu und aktualisiert das sichtbare Dienstblatt.',inputSchema:{type:'object',properties:{employeeId:{type:'string',description:'ID des Mitarbeiters'},unitId:{type:'string',description:'ID der Zieleinheit'}},required:['employeeId','unitId'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(input){if(typeof input!=='object'||input===null)throw new Error('Ungültige Eingabe');const candidate=input as Record<string,unknown>;if(typeof candidate.employeeId!=='string'||typeof candidate.unitId!=='string')throw new Error('employeeId und unitId sind erforderlich');const employee=employees.find(item=>item.id===candidate.employeeId);const unit=units.find(item=>item.id===candidate.unitId);if(!employee||!unit)throw new Error('Mitarbeiter oder Einheit nicht gefunden');if(!employee.inDuty)throw new Error('Mitarbeiter ist nicht im Dienst');assign(employee.id,unit.id);return{status:'assigned',employeeId:employee.id,unitId:unit.id};}},{signal:lifecycle.signal});
    void Promise.resolve(registration).catch(()=>undefined);return()=>lifecycle.abort();
  },[assign,employees,units]);
  return <div className="page">
    <PageTitle title="Dienstblatt" eyebrow="LIVE-ÜBERSICHT" subtitle="Donnerstag, 10. September · laufender Dienst" actions={<><button className="secondary-button"><Radio size={17}/>Einsatzfunk 2.00</button><button className="primary-button"><UserRound size={18}/>Person zuteilen</button></>}/>
    <section className="command-grid">
      <article className="md-state panel-glow"><div className="state-orb"><HeartPulse/></div><div><span className="eyebrow">MD STATUS</span><h2>Geöffnet</h2><p>Normaler Dienstbetrieb</p></div><button onClick={()=>setMode(mode==='Normalbetrieb'?'Großlage':'Normalbetrieb')}><span>{mode}</span><ChevronDown size={16}/></button></article>
      <article className="stat"><div className="stat-icon green"><UsersRound/></div><div><span>Aktiv im Dienst</span><strong>{active}</strong><small><b>{waiting.length}</b> nicht zugeteilt</small></div></article>
      <article className="stat"><div className="stat-icon amber"><MapPin/></div><div><span>Im Einsatz</span><strong>{onMission}</strong><small>Einheiten unterwegs</small></div></article>
      <article className="stat"><div className="stat-icon violet"><Stethoscope/></div><div><span>Verfügbar</span><strong>{units.filter(unit=>unit.status==='ready').length}</strong><small>einsatzbereite Einheiten</small></div></article>
    </section>
    <section className="workspace-grid"><div className="units-panel">
      <div className="section-head"><div><h2>Aktive Einheiten</h2><p>Personen können per Drag-and-drop umgesetzt werden</p></div><div className="segmented">{(['all','city','sandy'] as const).map(value=><button key={value} className={zone===value?'active':''} onClick={()=>setZone(value)}>{value==='all'?'Alle':value==='city'?'City':'Sandy'}</button>)}</div></div>
      <div className="unit-sections">{groups.map(group=><section key={group.label} className="unit-section"><h3 className="group-title">{group.label}<span>{group.items.length}</span></h3><div className="unit-grid">{group.items.map(unit=><UnitCard key={unit.id} unit={unit} onDrop={employeeId=>assign(employeeId,unit.id)}/>)}</div></section>)}</div>
    </div><aside className="right-rail">
      <article className="side-card"><div className="side-card__head"><div><span className="eyebrow">LEITSTELLE</span><h2>Führung & Funk</h2></div><span className="live-badge">LIVE</span></div>{employees.slice(0,2).map((person,index)=><div className="lead-row" key={person.id}><span className={`avatar ${index===0?'gold':''}`}>{person.name.split(' ').map(part=>part[0]).join('').slice(0,2)}</span><div><strong>{person.name}</strong><small>{index===0?'Leitstelle · Funk 9.00':'Co-Leitstelle'}</small></div><Radio size={17}/></div>)}</article>
      <article className="side-card drop-zone" onDragOver={event=>event.preventDefault()}><div className="side-card__head"><div><span className="eyebrow">BEREITSCHAFT</span><h2>Nicht zugeteilt</h2></div><b className="count">{waiting.length}</b></div><div className="waiting-list">{waiting.map(person=><button key={person.id} draggable onDragStart={event=>event.dataTransfer.setData('employeeId',person.id)}><span className="avatar">{person.name.split(' ').map(part=>part[0]).join('').slice(0,2)}</span><span><strong>{person.name}</strong><small>{person.rank} · {person.species}</small></span><i/></button>)}</div></article>
      <article className="side-card event-card"><span className="eyebrow amber-text">NÄCHSTER TERMIN</span><div className="event-date"><strong>12</strong><span>SEP<br/>22:00</span></div><h3>Funk- & Einsatzschulung</h3><p><MapPin size={15}/>Sandy Shores MD</p><button className="event-action"><CalendarPlus size={15}/>Zum Kalender</button></article>
    </aside></section>
  </div>;
}
