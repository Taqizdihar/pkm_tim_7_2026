import test from 'node:test';
import assert from 'node:assert/strict';
import type {CareOccurrence} from '../api/careConditionTypes.ts';
import {activityByDate,addDays,filterActivity,monthDates,moveMonth,weekDates} from '../features/pets/agenda/calendar.ts';

test('Monday-first weeks cross months and years without device timezone arithmetic',()=>{
  assert.deepEqual(weekDates('2026-12-02'),['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06']);
  assert.equal(weekDates('2027-01-03')[0],'2026-12-28');
  assert.equal(addDays('2026-12-31',1),'2027-01-01');
});

test('month navigation clamps and month grids span leap days and adjacent months',()=>{
  assert.equal(moveMonth('2028-01-31',1),'2028-02-29');
  assert.equal(moveMonth('2027-01-31',1),'2027-02-28');
  assert.equal(moveMonth('2026-12-31',1),'2027-01-31');
  assert.equal(monthDates('2026-12-02')[0],'2026-11-30');
  assert.equal(monthDates('2026-12-02').at(-1),'2027-01-03');
  assert.equal(monthDates('2026-08-24').length,42);
});

test('markers and filters use persisted status and keep concerns independent of completion',()=>{
  const items=[
    {localDate:'2026-12-01',status:'completed-late',state:'completed',outcome:'checked-concern'},
    {localDate:'2026-12-01',status:'cancelled',state:'cancelled'},
    {localDate:'2026-12-02',status:'missed',state:'open'},
  ] as CareOccurrence[];
  assert.deepEqual([...activityByDate(items)],[['2026-12-01',1],['2026-12-02',1]]);
  assert.ok(filterActivity(items[0],'completed')&&filterActivity(items[0],'concern'));
  assert.ok(filterActivity(items[2],'missed')&&!filterActivity(items[2],'overdue'));
  assert.ok(!filterActivity(items[1],'open'));
});
