import { describe, expect, it } from 'vitest';
import { NPCManager } from '../../src/systems/npc/NPCManager';

describe('NPCManager', () => {
  it('creates a randomized queue containing every JSON character before repeating', () => {
    const manager = new NPCManager();
    const records = manager.getRecords();
    const queue = manager.createRandomizedQueue(records.length, () => 0);

    expect(queue).toHaveLength(records.length);
    expect(new Set(queue)).toEqual(new Set(records.map((record) => record.id)));
    expect(queue).not.toEqual(records.map((record) => record.id));
  });

  it('avoids repeating a visitor when the shuffled queue starts a new cycle', () => {
    const manager = new NPCManager();
    const queue = manager.createRandomizedQueue(manager.getRecords().length + 1, () => 0);

    expect(queue[queue.length - 1]).not.toBe(queue[queue.length - 2]);
  });

  it('consumes fuel between visits, including when a vehicle was full', () => {
    const manager = new NPCManager();
    const vehicle = manager.getRecord('npc_maria')?.vehicle;
    expect(vehicle).toBeDefined();
    if (!vehicle) throw new Error('Test NPC is missing');

    const originalFuelLevel = vehicle.fuelLevel;
    try {
      vehicle.fuelLevel = vehicle.tankCapacity;
      manager.consumeFuelForTravel('npc_maria');

      expect(vehicle.fuelLevel).toBeLessThan(vehicle.tankCapacity);
      expect(vehicle.tankCapacity - vehicle.fuelLevel).toBeGreaterThan(0);

      vehicle.fuelLevel = 1;
      manager.consumeFuelForTravel('npc_maria');
      expect(vehicle.fuelLevel).toBe(0);
    } finally {
      vehicle.fuelLevel = originalFuelLevel;
    }
  });

  it('reports an unknown NPC when consuming travel fuel', () => {
    const manager = new NPCManager();

    expect(() => manager.consumeFuelForTravel('missing')).toThrow('NPC не найден: missing');
  });
});
