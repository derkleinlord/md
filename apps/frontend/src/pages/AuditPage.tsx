import { ArrowRight, CalendarDays, Download, FilePenLine, Filter, KeyRound, Search, ShieldCheck, UserCog, UsersRound } from 'lucide-react';
import { PageTitle } from '../components/PageTitle';

const events=[
  {time:'22:37',date:'Heute',actor:'Max Drake',action:'Zuteilung geändert',detail:'Jax Dellano → EMS 2 City',icon:UsersRound,tone:'blue'},
  {time:'22:31',date:'Heute',actor:'Hans Eloris',action:'MD-Status geändert',detail:'Geschlossen → Geöffnet',icon:ShieldCheck,tone:'green'},
  {time:'22:18',date:'Heute',actor:'Serenity Light',action:'Dokument bearbeitet',detail:'Dienstvorschriften',icon:FilePenLine,tone:'violet'},
  {time:'21:55',date:'Heute',actor:'Alicia Throne',action:'Termin erstellt',detail:'Psychologie Peer-Therapie',icon:CalendarDays,tone:'amber'},
  {time:'21:42',date:'Heute',actor:'Max Drake',action:'Benutzerrolle geändert',detail:'Cenzig Gonzalez · Mitarbeitende',icon:UserCog,tone:'red'},
  {time:'21:10',date:'Heute',actor:'Hans Eloris',action:'Erfolgreich angemeldet',detail:'Sitzung über Weboberfläche',icon:KeyRound,tone:'green'},
];
export function AuditPage(){return <div className="page"><PageTitle title="Protokoll" eyebrow="NACHVOLLZIEHBARKEIT" subtitle="Unveränderliche Historie wichtiger Änderungen" actions={<button className="secondary-button"><Download size={17}/>Exportieren</button>}/><section className="data-panel audit-panel"><div className="data-toolbar"><label className="search-field"><Search size={17}/><input placeholder="Person, Aktion oder Eintrag suchen"/></label><button className="secondary-button"><Filter size={16}/>Filter</button></div><div className="audit-list">{events.map((event,index)=>{const Icon=event.icon;return <article key={`${event.time}-${event.actor}`}><div className="audit-time"><strong>{event.time}</strong><span>{event.date}</span></div><span className={`audit-icon ${event.tone}`}><Icon/></span><div className="audit-content"><p><strong>{event.actor}</strong><ArrowRight size={13}/><span>{event.action}</span></p><small>{event.detail}</small></div><span className="audit-id">#{1842-index}</span></article>;})}</div><footer className="audit-footer"><span>Einträge werden aus Sicherheitsgründen nicht verändert oder gelöscht.</span><button>Weitere laden</button></footer></section></div>}
