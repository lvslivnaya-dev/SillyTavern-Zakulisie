import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPlan } from '../src/core/house-plan.js';
import { autoCorridors, changeStairs, floorBelow, removeRoom, roomBeside, shareStairs } from '../src/core/plan-studio.js';

const room = (id, x, y, w, h, extra = {}) => ({ id, name: id, kind: 'room', x, y, w, h, ...extra });

test('one staircase is shown on both floors, moves together and goes away together', () => {
  const plan = cleanPlan({ floors: [{ level: 1, rooms: [room('a', 0, 0, 4, 4), { id: 's', name: 'Лестница', kind: 'stairs', x: 5, y: 0, w: 3, h: 3, link: 's' }] }, { level: 2, rooms: [room('b', 0, 0, 4, 4)] }] });
  const shared = shareStairs(plan);
  const upper = shared.floors[1].rooms.find(item => item.kind === 'stairs');
  assert.ok(upper?.top && upper.link === 's' && upper.x === 5 && upper.w === 3, 'the upper floor got its half');
  assert.equal(shareStairs(shared).floors[1].rooms.length, 2, 'asking again changes nothing');
  const moved = changeStairs(shared, upper.id, { x: 6, y: 1, turn: 1 });
  assert.deepEqual(moved.floors.map(floor => floor.rooms.find(item => item.kind === 'stairs')).map(item => [item.x, item.y, item.turn]), [[6, 1, 1], [6, 1, 1]]);
  assert.equal(removeRoom(moved, 's').floors.flatMap(floor => floor.rooms).filter(item => item.kind === 'stairs').length, 0);
});

test('stairs of an old plan standing one over the other are tied; lonely ones are left as they were', () => {
  const stairs = (id, x) => ({ id, name: 'Лестница', kind: 'stairs', x, y: 0, w: 3, h: 3 });
  const tied = shareStairs(cleanPlan({ floors: [{ level: 1, rooms: [stairs('s1', 0)] }, { level: 2, rooms: [stairs('s2', 0)] }] }));
  assert.equal(tied.floors[1].rooms.length, 1);
  assert.ok(tied.floors[1].rooms[0].top && tied.floors[0].rooms[0].link === tied.floors[1].rooms[0].link);
  const apart = shareStairs(cleanPlan({ floors: [{ level: 1, rooms: [stairs('s1', 0)] }, { level: 2, rooms: [stairs('s2', 10)] }] }));
  assert.ok(!apart.floors[0].rooms[0].link, 'two different staircases stay two');
});

test('the floor below is the one under; the yard is under nothing', () => {
  const plan = cleanPlan({ floors: [{ level: -1, rooms: [room('c', 0, 0, 3, 3)] }, { level: 1, rooms: [room('a', 0, 0, 3, 3)] }, { level: 2, rooms: [room('b', 0, 0, 3, 3)] }, { level: 0, rooms: [room('y', 0, 0, 3, 3)] }] });
  assert.equal(floorBelow(plan, 2).level, 1);
  assert.equal(floorBelow(plan, 1).level, -1, 'the cellar is under the first floor');
  assert.equal(floorBelow(plan, -1), null);
});

test('a room built opposite another one gets a corridor between them; a longer one grows it; touching rooms need none', () => {
  const floor = { level: 1, rooms: [room('a', 0, 0, 4, 4), room('b', 6, 0, 4, 4)] };
  const { floor: made, made: count } = autoCorridors(floor, 'b');
  const hall = made.rooms.find(item => item.kind === 'corridor');
  assert.equal(count, 1);
  assert.deepEqual([hall.x, hall.y, hall.w, hall.h], [4, 0, 2, 4]);
  const longer = autoCorridors({ ...made, rooms: [...made.rooms, room('c', 0, 6, 4, 4)] }, 'c');
  assert.deepEqual(longer.floor.rooms.filter(item => item.kind === 'corridor').map(item => [item.x, item.y, item.w, item.h]), [[4, 0, 2, 4], [0, 4, 4, 2]], 'a room below gets its own strip');
  const grown = autoCorridors({ level: 1, rooms: [...made.rooms, room('d', 6, 4.5, 4, 4)] }, 'd');
  assert.ok(grown.floor.rooms.find(item => item.kind === 'corridor' && item.x === 4)?.h >= 4, 'the corridor between a and b stays');
  const near = autoCorridors({ level: 1, rooms: [room('a', 0, 0, 4, 4), room('b', 4, 0, 4, 4)] }, 'b');
  assert.equal(near.made, 0, 'sharing a wall: no corridor');
  const far = autoCorridors({ level: 1, rooms: [room('a', 0, 0, 4, 4), room('b', 9, 0, 4, 4)] }, 'b');
  assert.equal(far.made, 0, 'five metres is a hall, not a corridor');
  const blocked = autoCorridors({ level: 1, rooms: [room('a', 0, 0, 4, 4), room('b', 6, 0, 4, 4), room('wall', 4, 0, 2, 2)] }, 'b');
  assert.ok(!blocked.floor.rooms.some(item => item.kind === 'corridor' && item.h > 2) , 'a room in the strip is not built over');
});

test('a room added beside another stands a corridor away, on free ground', () => {
  const floor = { level: 1, rooms: [room('a', 2, 2, 4, 4)] };
  assert.deepEqual(roomBeside(floor, floor.rooms[0], 'right', { w: 4, h: 3 }), { x: 8, y: 2, w: 4, h: 3 });
  assert.deepEqual(roomBeside(floor, floor.rooms[0], 'bottom', { w: 4, h: 3, corridor: false }), { x: 2, y: 6, w: 4, h: 3 });
  assert.equal(roomBeside(floor, floor.rooms[0], 'left', { w: 4, h: 3 }), null, 'off the edge of the plan');
  const busy = { level: 1, rooms: [room('a', 2, 2, 4, 4), room('b', 8, 2, 4, 4)] };
  const spot = roomBeside(busy, busy.rooms[0], 'right', { w: 4, h: 3 });
  assert.ok(spot && spot.y !== 2, 'shifted along the side, not over the other room');
});
