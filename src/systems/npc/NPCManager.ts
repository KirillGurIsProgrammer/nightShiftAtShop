import npcData from '../../data/npcs/npcs.json';
import type { NPCRecord, NPCState } from '../../entities/NPC';

export class NPCManager {
  private readonly records = npcData as NPCRecord[];
  private readonly states = new Map<string, NPCState>();

  getRecord(id: string): NPCRecord | undefined {
    return this.records.find((npc) => npc.id === id);
  }

  getRecords(): NPCRecord[] {
    return this.records.map((npc) => ({ ...npc, vehicle: { ...npc.vehicle }, documents: { ...npc.documents } }));
  }

  selectRandomVisitor(previousVisitorId = '', allowKiller = true): NPCRecord {
    const availableRecords = this.records.filter((npc) => allowKiller || npc.visitorType !== 'killer');
    const candidates = availableRecords.filter((npc) => npc.id !== previousVisitorId);
    const pool = candidates.length > 0 ? candidates : availableRecords;
    const visitor = pool[Math.floor(Math.random() * pool.length)];
    if (!visitor) throw new Error('Нет доступных NPC');
    return visitor;
  }

  createRandomizedQueue(count: number, random: () => number = Math.random, maxKillerCount = 2): string[] {
    const queue: string[] = [];
    let killerCount = 0;

    while (queue.length < count) {
      const shuffled = [...this.records];
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex]!, shuffled[index]!];
      }

      const lastQueuedId = queue.at(-1);
      if (shuffled.length > 1 && shuffled[0]?.id === lastQueuedId) {
        const differentVisitorIndex = shuffled.findIndex((npc) => npc.id !== lastQueuedId);
        if (differentVisitorIndex > 0) {
          [shuffled[0], shuffled[differentVisitorIndex]] = [shuffled[differentVisitorIndex]!, shuffled[0]!];
        }
      }

      let addedVisitors = 0;
      for (const npc of shuffled) {
        if (queue.length >= count) break;
        if (npc.visitorType === 'killer' && killerCount >= maxKillerCount) continue;
        queue.push(npc.id);
        addedVisitors += 1;
        if (npc.visitorType === 'killer') killerCount += 1;
      }
      if (addedVisitors === 0) throw new Error('Нет подходящих посетителей для очереди');
    }

    return queue;
  }

  getState(id: string): NPCState {
    const existing = this.states.get(id);
    if (existing) return existing;
    const created: NPCState = {
      npcId: id, trust: 50, suspicion: 20, mood: 50, relationship: 50,
      visitCount: 0, knownFacts: [], storyFlags: [], interactionHistory: [],
    };
    this.states.set(id, created);
    return created;
  }

  selectVisitor(night: number, seedOffset = 0): NPCRecord {
    const candidates = this.records.filter((npc) => npc.schedule.includes(night) || npc.schedule.includes(((night - 1) % 5) + 1));
    const pool = candidates.length > 0 ? candidates : this.records;
    const index = Math.abs(seedOffset + night * 3) % pool.length;
    const record = pool[index];
    if (!record) throw new Error('Нет доступных NPC');
    this.getState(record.id).visitCount += 1;
    return record;
  }

  consumeFuelForTravel(id: string): void {
    const record = this.getRecord(id);
    if (!record) throw new Error(`NPC не найден: ${id}`);

    const vehicle = record.vehicle;
    const tripConsumption = Math.ceil(vehicle.tankCapacity * 0.25);
    vehicle.fuelLevel = Math.max(0, Math.min(vehicle.tankCapacity, vehicle.fuelLevel) - tripConsumption);
  }

  recordInteraction(id: string, message: string): void {
    const state = this.getState(id);
    state.interactionHistory.push(message);
  }

  adjustRelationship(id: string, amount: number): void {
    const state = this.getState(id);
    state.relationship = Math.max(0, Math.min(100, state.relationship + amount));
  }

  exportStates(): NPCState[] {
    return [...this.states.values()].map((state) => ({ ...state, knownFacts: [...state.knownFacts], storyFlags: [...state.storyFlags], interactionHistory: [...state.interactionHistory] }));
  }

  restoreStates(states: NPCState[]): void {
    this.states.clear();
    states.forEach((state) => this.states.set(state.npcId, { ...state, knownFacts: [...state.knownFacts], storyFlags: [...state.storyFlags], interactionHistory: [...state.interactionHistory] }));
  }
}
