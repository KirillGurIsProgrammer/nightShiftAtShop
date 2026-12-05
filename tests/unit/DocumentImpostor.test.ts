import { describe, expect, it } from 'vitest';
import type { NPCRecord } from '../../src/entities/NPC';
import { DocumentGenerator } from '../../src/systems/inspection/DocumentGenerator';
import { ImpostorGenerator } from '../../src/systems/inspection/ImpostorGenerator';
import { InspectionManager } from '../../src/systems/inspection/InspectionManager';

const npc: NPCRecord = {
  id: 'test-npc', name: 'Тестовый Клиент', age: 40, residence: 'Тестово', profession: 'Тест', personality: 'Спокойный', appearance: 'Куртка',
  vehicle: { make: 'Volga', model: '3110', color: 'Бордовый', plate: 'А100АА27', fuelType: 'petrol', tankCapacity: 55, fuelLevel: 10 },
  documents: { licenseCategory: 'B', licenseExpiry: '2028-01-01', insuranceExpiry: '2028-01-01' }, preferences: [], schedule: [1], appearanceChance: 1,
  history: 'Тестовая история', storyFeatures: [], behaviorProfile: 'Normal', visitorType: 'ordinary',
};

describe('Document and impostor generation', () => {
  it('creates a complete document set for a valid NPC', () => {
    const set = new DocumentGenerator().generate(npc, 1);
    expect(set.identity.documentNumber).toBeTruthy();
    expect(set.license.ownerName).toBe(npc.name);
    expect(set.registration.plate).toBe(npc.vehicle.plate);
  });

  it('creates an impostor with a real plate mismatch', () => {
    const profile = new ImpostorGenerator().generate(npc, 1701, 3);
    const set = new DocumentGenerator().generate(npc, 3, profile);
    const issues = new InspectionManager().compare(npc, [set.identity, set.license, set.registration, set.insurance]);
    expect(profile.isImpostor).toBe(true);
    expect(profile.issues.length).toBeGreaterThan(0);
    if (profile.type === 'fake-registration') expect(issues).toContain('plate');
  });

  it('detects an expired license', () => {
    const profile = new ImpostorGenerator().generate(npc, 1701, 2);
    const set = new DocumentGenerator().generate(npc, 2, { ...profile, type: 'fake-license' });
    const issues = new InspectionManager().compare(npc, [set.identity, set.license, set.registration, set.insurance]);
    expect(issues).toContain('expiry');
  });
});
