import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import type { DutyState, UnitStatus } from '@witch-town/shared';
import { applyAssignment } from '../data/assignment';

export type DemoEmployee = {
  id: string; serviceNumber: string; name: string; rank: string; phone: string; species: string;
  dutyState: DutyState; inDuty: boolean; hiredAt: string; promotedAt: string | null;
  specialties: string[]; permissions: string[]; note?: string | undefined;
};

export type DemoUnit = {
  id: string; label: string; kind: string; zone: 'city' | 'sandy' | 'psych' | 'other';
  status: UnitStatus; channel: string; room?: string | undefined; capacity: number; crewIds: string[];
};

const employeesSeed: DemoEmployee[] = [
  { id:'hans',serviceNumber:'01',name:'Hans Eloris',rank:'Chief of Medical Department',phone:'4455',species:'Magier',dutyState:'active',inDuty:true,hiredAt:'2026-02-16',promotedAt:'2026-03-27',specialties:['Leitung','Energetische Magie'],permissions:['City','Sandy','Tablet'],note:'Hans / Fee / Fisch' },
  { id:'mystik',serviceNumber:'04',name:'Mystik Luong Silvermoon',rank:'Dr. med.',phone:'(902) 959-6651',species:'Werwolf',dutyState:'active',inDuty:true,hiredAt:'2026-06-06',promotedAt:'2026-07-04',specialties:['Allgemeinmedizin','Runenmagie'],permissions:['City','Sandy','Guarma','Tablet'] },
  { id:'pascal',serviceNumber:'07',name:'Pascal Desantis',rank:'Assistenzarzt',phone:'(907) 961-1093',species:'Werwolf',dutyState:'active',inDuty:true,hiredAt:'2026-05-09',promotedAt:'2026-06-21',specialties:['Ausbilder'],permissions:['City','Sandy','Tablet'] },
  { id:'john',serviceNumber:'10',name:'John Sinclair',rank:'Notfallsanitäter',phone:'(520) 379-3808',species:'Vampir',dutyState:'active',inDuty:true,hiredAt:'2026-08-26',promotedAt:null,specialties:[],permissions:['City','Sandy','Tablet'] },
  { id:'skylar',serviceNumber:'12',name:'Skylar Elaris',rank:'Notfallsanitäter',phone:'2411',species:'Kitsune',dutyState:'active',inDuty:true,hiredAt:'2026-09-03',promotedAt:null,specialties:[],permissions:['City','Sandy'] },
  { id:'serenity',serviceNumber:'14',name:'Serenity Light',rank:'Assistenzärztin',phone:'3104',species:'Magierin / Sirene',dutyState:'active',inDuty:true,hiredAt:'2026-07-20',promotedAt:'2026-07-27',specialties:['Schattenmagie','Blutmagie'],permissions:['City','Sandy','Tablet'] },
  { id:'alicia',serviceNumber:'20',name:'Alicia Throne',rank:'Assistenzärztin',phone:'2411',species:'Werwolf',dutyState:'active',inDuty:true,hiredAt:'2026-08-18',promotedAt:'2026-08-19',specialties:['Psychologie'],permissions:['City','Sandy','Tablet'] },
  { id:'aurora',serviceNumber:'33',name:'Aurora Moonlight',rank:'Ärztin',phone:'(480) 250-0420',species:'Vampir',dutyState:'leave',inDuty:false,hiredAt:'2026-06-03',promotedAt:null,specialties:['Allgemeinmedizin'],permissions:['City','Sandy','Guarma'],note:'06.09.–14.09. Urlaub' },
  { id:'jax',serviceNumber:'18',name:'Jax Dellano',rank:'Notfallsanitäter',phone:'(205) 574-9659',species:'Magier',dutyState:'active',inDuty:true,hiredAt:'2026-08-10',promotedAt:null,specialties:[],permissions:['City','Sandy','Tablet'],note:'Funkschulung erneuern' },
  { id:'lilith',serviceNumber:'69',name:'Lilith de Sangre',rank:'Sanitäterin',phone:'(205) 662-6258',species:'Vampir',dutyState:'active',inDuty:true,hiredAt:'2026-06-09',promotedAt:'2026-08-09',specialties:[],permissions:['City','Sandy','Tablet'] },
  { id:'cenzig',serviceNumber:'27',name:'Cenzig Gonzalez',rank:'Azubi',phone:'(520) 625-6807',species:'Hexer',dutyState:'irregular',inDuty:true,hiredAt:'2026-09-07',promotedAt:null,specialties:[],permissions:['City'] },
];

const unitsSeed: DemoUnit[] = [
  {id:'ems1',label:'EMS 1 City',kind:'Außendienst',zone:'city',status:'ready',channel:'9.00',capacity:3,crewIds:['mystik','skylar']},
  {id:'ems2',label:'EMS 2 City',kind:'Außendienst',zone:'city',status:'mission',channel:'9.00',capacity:3,crewIds:['serenity']},
  {id:'delta1',label:'Delta 1 City',kind:'Außendienst',zone:'city',status:'pause',channel:'9.00',capacity:3,crewIds:['john']},
  {id:'ems4',label:'EMS 4 Sandy',kind:'Außendienst',zone:'sandy',status:'ready',channel:'9.00',capacity:3,crewIds:[]},
  {id:'team1',label:'Team 1 City',kind:'Innendienst',zone:'city',status:'free',channel:'—',room:'Behandlung 1',capacity:3,crewIds:[]},
  {id:'psycho',label:'Psychologie City',kind:'Psychologie',zone:'psych',status:'ready',channel:'—',room:'Psy 1',capacity:2,crewIds:['alicia']},
];

type ContextValue = { employees: DemoEmployee[]; units: DemoUnit[]; assign: (employeeId: string, unitId: string, slot?: number) => void; toggleDuty: (employeeId: string) => void; };
const DemoDataContext=createContext<ContextValue|null>(null);

export function DemoDataProvider({children}:{children:ReactNode}){
  const [employees,setEmployees]=useState<DemoEmployee[]>(import.meta.env.DEV?employeesSeed:[]);const [units,setUnits]=useState<DemoUnit[]>(import.meta.env.DEV?unitsSeed:[]);
  useEffect(()=>{if(import.meta.env.DEV)return;let active=true;const load=async()=>{const [employeeResponse,unitResponse]=await Promise.all([fetch('/api/employees',{credentials:'include'}),fetch('/api/units',{credentials:'include'})]);if(!employeeResponse.ok||!unitResponse.ok)throw new Error('Daten konnten nicht geladen werden');const employeeRows=await employeeResponse.json() as Array<Record<string,unknown>>;const unitRows=await unitResponse.json() as Array<Record<string,unknown>>;if(!active)return;setEmployees(employeeRows.map(row=>({id:String(row.id),serviceNumber:String(row.service_number),name:String(row.name),rank:String(row.rank??'Ohne Rang'),phone:String(row.phone??'—'),species:String(row.species??'Unbekannt'),dutyState:String(row.duty_state) as DutyState,inDuty:Boolean(row.in_duty),hiredAt:String(row.hired_at),promotedAt:row.promoted_at?String(row.promoted_at):null,specialties:Array.isArray(row.specialties)?row.specialties.map(String):[],permissions:Array.isArray(row.permission_flags)?row.permission_flags.map(String):[],note:row.note?String(row.note):undefined})));setUnits(unitRows.map(row=>({id:String(row.id),label:String(row.name),kind:String(row.type)==='field'?'Außendienst':String(row.type)==='inside'?'Innendienst':String(row.type)==='psychology'?'Psychologie':'Weitere',zone:String(row.zone)==='psychology'?'psych':String(row.zone) as DemoUnit['zone'],status:String(row.status) as UnitStatus,channel:String(row.radio_channel??'—'),room:row.room?String(row.room):undefined,capacity:Number(row.capacity),crewIds:Array.isArray(row.crew)?row.crew.map(member=>String((member as Record<string,unknown>).employeeId)):[]})));};void load().catch(()=>undefined);return()=>{active=false};},[]);
  const value=useMemo<ContextValue>(()=>({employees,units,
    assign(employeeId,unitId,slot){const target=units.find(unit=>unit.id===unitId);const position=(slot??target?.crewIds.length??0)+1;setUnits(current=>applyAssignment(current,employeeId,unitId,slot));if(import.meta.env.PROD)void fetch('/api/units/assign',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({employeeId,unitId,position})});},
    toggleDuty(employeeId){const current=employees.find(employee=>employee.id===employeeId);const inDuty=!current?.inDuty;setEmployees(items=>items.map(employee=>employee.id===employeeId?{...employee,inDuty}:employee));if(!inDuty)setUnits(items=>items.map(unit=>({...unit,crewIds:unit.crewIds.filter(id=>id!==employeeId)})));if(import.meta.env.PROD)void fetch('/api/employees/duty',{method:'PATCH',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({employeeId,inDuty})});},
  }),[employees,units]);
  return <DemoDataContext.Provider value={value}>{children}</DemoDataContext.Provider>;
}
export function useDemoData(){const context=useContext(DemoDataContext);if(!context)throw new Error('DemoDataProvider missing');return context;}
