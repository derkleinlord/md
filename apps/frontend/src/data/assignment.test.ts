import { describe, expect, it } from 'vitest';
import { applyAssignment } from './assignment';
import type { DemoUnit } from '../contexts/DemoDataContext';

const units: DemoUnit[] = [
  { id:'a',label:'EMS 1',kind:'Außendienst',zone:'city',status:'ready',channel:'9.00',capacity:2,crewIds:['one'] },
  { id:'b',label:'EMS 2',kind:'Außendienst',zone:'city',status:'ready',channel:'9.00',capacity:2,crewIds:['two'] },
];

describe('applyAssignment',()=>{
  it('moves a person instead of duplicating the active assignment',()=>{
    const result=applyAssignment(units,'one','b');
    expect(result[0]?.crewIds).toEqual([]);
    expect(result[1]?.crewIds).toEqual(['two','one']);
    expect(result.flatMap(unit=>unit.crewIds).filter(id=>id==='one')).toHaveLength(1);
  });
  it('rejects assignment into a full unit',()=>expect(()=>applyAssignment([{...units[1]!,capacity:1}],'three','b')).toThrow('UNIT_FULL'));
});
