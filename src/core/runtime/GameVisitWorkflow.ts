import { GameContext } from './GameContext';
import type { IdentityDocument } from '../../entities/Document';
import { getVisitCompletionBlocker } from '../../systems/npc/VisitManager';
import { calculateDecisionPoints, calculateServicePoints } from '../../systems/score/ScoreRules';
import {
  BULLETS_PER_NIGHT,
  KILLER_APPROVAL_PENALTY_POINTS,
  MAX_KILLER_VISITS_PER_NIGHT,
  calculateShotPoints,
} from '../../systems/score/WeaponRules';

const MIN_VISITOR_SPAWN_DELAY = 12;
const MAX_VISITOR_SPAWN_DELAY = 25;

export abstract class GameVisitWorkflow extends GameContext {
  private nextSpawnTime = 0;
  private spawnElapsedSeconds = 0;

  protected initializeNight(night: number): void {
    const definition = night === 1 ? this.nightManager.getNight() : this.nightManager.createNight(night);
    this.state.shift.night = definition.night;
    this.state.shift.shiftMinutes = definition.startMinutes;
    this.nightStats = { visitors: 0, served: 0, refused: 0, correct: 0, wrong: 0, caught: 0, missed: 0, innocentRefused: 0, revenue: 0, expenses: 0, score: 0, shots: 0, killersCaught: 0, killersMissed: 0, innocentShots: 0, killersAppeared: 0 };
    this.nextNightStarted = false;
    this.nightCompleted = false;
    this.spawnElapsedSeconds = 0;
    this.nextSpawnTime = this.getRandomSpawnDelay();
    this.bulletsRemaining = BULLETS_PER_NIGHT;
    this.ui.hud.ammo = this.bulletsRemaining;

    const rules = this.ruleManager.generate(definition.night, this.seed);
    this.ui.notices = rules.map((rule) => ({ title: rule.title, text: rule.description }));

    this.nightQueue = this.npc.createRandomizedQueue(definition.visitorTarget, Math.random, MAX_KILLER_VISITS_PER_NIGHT);

    this.impostorIds.clear();
    const impostorIndex = Math.abs(this.seed + definition.night * 5) % this.nightQueue.length;
    const impostorId = this.nightQueue[impostorIndex];
    if (impostorId) this.impostorIds.add(impostorId);
    const firstId = this.nightQueue.shift();
    if (firstId) this.setupVisitor(firstId);
  }

  protected shootVisitor(): void {
    if (this.visitResolved || this.bulletsRemaining <= 0) return;
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;

    this.bulletsRemaining -= 1;
    this.ui.hud.ammo = this.bulletsRemaining;
    this.visitResolved = true;
    this.visitTimerRunning = false;
    this.visitCompleted = true;
    this.visitManager.completeInspection(this.visit);
    this.visitManager.makeDecision(this.visit, false, 'Посетитель застрелен');
    this.visitManager.completePayment(this.visit);

    const isKiller = record.visitorType === 'killer';
    const points = calculateShotPoints(isKiller);
    this.events.emit('weapon.shot', { isKiller });

    this.addScore(points);
    this.nightStats.score += points;
    this.nightStats.shots += 1;

    if (isKiller) {
      this.nightStats.correct += 1;

      this.totalCorrectDecisions += 1;
      this.nightStats.killersCaught += 1;
      this.journal.push(`Опасный посетитель ${record.name} остановлен.`);
      this.events.emit('ui.tooltip', { text: `Опасный посетитель ${record.name} остановлен. +${points} очков`, visible: true });
    } else {
      this.nightStats.wrong += 1;
      this.nightStats.innocentShots += 1;
      this.economy.adjustReputation(-5);
      this.npc.adjustRelationship(record.id, -10);
      this.journal.push(`Посетитель ${record.name} оказался не маньяком.`);
      this.events.emit('ui.tooltip', { text: `Ошибка: ${record.name} не был маньяком. ${points} очков`, visible: true });

      this.events.emit('wrong-decision', { count: this.nightStats.wrong });
    }

    this.nextVisitor(false);
  }

  protected setupVisitor(id: string): void {
    const record = this.npc.getRecord(id);
    if (!record) return;
    this.nightStats.visitors += 1;
    if (record.visitorType === 'killer') this.nightStats.killersAppeared += 1;
    this.visitorId = id;
    this.visitElapsedSeconds = 0;
    this.visitTimerRunning = false;
    this.visitCompleted = false;
    this.visitResolved = false;
    this.dialogueNodeId = 'greeting';
    this.dialogueRuntime = null;
    this.dialogueHistory.splice(0, this.dialogueHistory.length);
    this.impostorProfile = this.impostorIds.has(id) ? this.impostorGenerator.generate(record, this.seed, this.nightManager.getNightNumber()) : null;
    this.documentSet = this.documentGenerator.generate(record, this.nightManager.getNightNumber(), this.impostorProfile ?? undefined);

    const pumpId = this.fuel.selectPumpForFuelType(record.vehicle.fuelType, this.seed + record.name.length).id;
    this.visit = this.visitManager.create(id, pumpId, record.preferences[0] ?? null);
    this.visitManager.receiveRequest(this.visit);
    this.cashLiters = 999;
    this.cashItemId = this.visit.purchaseItemId;
    this.cashFuelLiters = 0;
    this.cashFuelCost = 0;
    this.cashSaleMessage = null;
    this.state.setActivity('Посетитель у окна — ожидает внимания');
  }

  protected getDocuments(): IdentityDocument[] {
    if (!this.documentSet) {
      const record = this.npc.getRecord(this.visitorId);
      if (!record) return [];
      return [
        { id: 'license', type: 'license', ownerName: record.name, plate: record.vehicle.plate, vehicleModel: `${record.vehicle.make} ${record.vehicle.model}`, licenseCategory: record.documents.licenseCategory, expiryDate: record.documents.licenseExpiry, photoMatches: true },
        { id: 'registration', type: 'registration', ownerName: record.name, plate: record.vehicle.plate, vehicleModel: `${record.vehicle.make} ${record.vehicle.model}`, licenseCategory: record.documents.licenseCategory, expiryDate: '2028-10-01', photoMatches: true },
        { id: 'insurance', type: 'insurance', ownerName: record.name, plate: record.vehicle.plate, vehicleModel: `${record.vehicle.make} ${record.vehicle.model}`, licenseCategory: record.documents.licenseCategory, expiryDate: record.documents.insuranceExpiry, photoMatches: true },
      ];
    }
    return [this.documentSet.identity, this.documentSet.license, this.documentSet.registration, this.documentSet.insurance, ...(this.documentSet.temporary ? [this.documentSet.temporary] : [])];
  }

  protected renderDocuments(): void {
    this.visitManager.beginInspection(this.visit);
    this.state.setActivity('Сверка документов');
    const documents = this.getDocuments();
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    this.setTitle('Документы посетителя', {
      page: 'documents',
      cards: [
        {
          title: 'ДАННЫЕ БАЗЫ',
          details: [
            `ФИО: ${record.name}`,
            `Возраст: ${record.age} · Место жительства: ${record.residence}`,
            `Профессия: ${record.profession}`,
            `Автомобиль: ${record.vehicle.make} ${record.vehicle.model}, ${record.vehicle.color}`,
            `Госномер: ${record.vehicle.plate}`,
            `Внешний вид: ${record.appearance}`,
            `Манера общения: ${record.personality}`,
            `Топливо: ${record.vehicle.fuelType === 'diesel' ? 'дизель' : 'бензин'}`,
          ],
        },
        {
          title: 'ОТВЕТЫ ПОСЕТИТЕЛЯ',
          details: this.dialogueHistory.length ? [...this.dialogueHistory.slice(-8)] : ['Посетитель пока не отвечал на вопросы.'],
        },
      ],
      documents: documents.map((document) => ({
        title: document.type === 'identity' ? 'Удостоверение личности' : document.type === 'license' ? 'Водительское удостоверение' : document.type === 'registration' ? 'Регистрационные документы' : document.type === 'temporary' ? 'Временное удостоверение' : 'Страховка',
        ownerName: document.ownerName,
        plate: document.plate,
        vehicleModel: document.vehicleModel,
        expiryDate: document.expiryDate,
        details: [
          ...(document.documentNumber ? [`Номер: ${document.documentNumber}`] : []),
          ...(document.issuingAuthority ? [`Орган выдачи: ${document.issuingAuthority}`] : []),
          ...(document.dateOfBirth ? [`Дата рождения: ${document.dateOfBirth}`] : []),
          ...(document.issueDate ? [`Выдано: ${document.issueDate}`] : []),
          ...(document.vin ? [`VIN: ${document.vin}`] : []),
          ...(document.vehicleColor ? [`Цвет: ${document.vehicleColor}`] : []),
          ...(document.restrictions?.length ? [`Ограничения: ${document.restrictions.join(', ')}`] : []),
        ],
      })),
      actions: [
        { label: 'Разрешить заправку', action: 'approve' },
        { label: 'Отказать', action: 'refuse', danger: true },
        {
          label: `Застрелить · патронов: ${this.bulletsRemaining}`,
          action: 'shoot',
          danger: true,
          disabled: this.bulletsRemaining <= 0,
          disabledReason: 'Патроны закончились до следующей смены.',
        },
        { label: 'Назад', action: 'back' },
      ],
    });
  }

  protected resolveVisit(decision: 'approve' | 'refuse'): void {
    if (this.visitResolved) return;
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    if (decision === 'approve' && record.visitorType === 'killer') {
      this.visitResolved = true;
      this.visitManager.completeInspection(this.visit);
      this.visitManager.makeDecision(this.visit, true);
      this.visitManager.completePayment(this.visit);

      this.events.emit('visit.impostorMissed', {});
      this.addScore(KILLER_APPROVAL_PENALTY_POINTS);
      this.nightStats.score += KILLER_APPROVAL_PENALTY_POINTS;
      this.nightStats.wrong += 1;
      this.nightStats.killersMissed += 1;

      this.events.emit('wrong-decision', { count: this.nightStats.wrong });
      this.economy.adjustReputation(-10);
      this.journal.push(`${record.name} был допущен и устроил нападение на станции, после чего скрылся.`);
      this.events.emit('ui.tooltip', { text: `${record.name} воспользовался разрешением и устроил нападение на станции.`, visible: true });
      this.state.setActivity('Посетитель допущен — последствия на станции');
      this.visitCompleted = true;
      this.visitTimerRunning = false;
      this.nextVisitor();
      return;
    }

    const result = this.inspection.evaluate(record, this.getDocuments(), decision);
    this.visitResolved = true;
    this.visitManager.completeInspection(this.visit);
    const decisionPoints = calculateDecisionPoints(result.correct);
    this.addScore(decisionPoints);
    this.nightStats.score += decisionPoints;

    if (result.correct) {
      this.nightStats.correct += 1;
      this.totalCorrectDecisions += 1;
      if (decision === 'refuse' && this.impostorProfile) this.nightStats.caught += 1;
      this.economy.adjustReputation(2);
      this.npc.adjustRelationship(record.id, 3);
    } else {
      this.nightStats.wrong += 1;
      this.events.emit('wrong-decision', { count: this.nightStats.wrong });
      if (decision === 'approve' && this.impostorProfile) this.nightStats.missed += 1;
      if (decision === 'refuse' && !this.impostorProfile) this.nightStats.innocentRefused += 1;
      this.nightStats.expenses += 150;
      this.economy.addExpense('fines', 150);
      this.economy.adjustReputation(-4);
      this.npc.adjustRelationship(record.id, -6);
      this.syncBalance();
    }

    if (decision === 'approve') {
      this.visitManager.makeDecision(this.visit, true);
      this.setTitle('Решение: РАЗРЕШЕНО', { page: 'result', message: `Автомобиль допущен к заправке на колонке ${this.visit.pumpId}.`, actions: [{ label: 'Начать заправку', action: 'fuel' }] });
    } else {
      this.visitManager.makeDecision(this.visit, false, 'Игрок отказал в обслуживании');
      this.visitManager.completePayment(this.visit);
      this.journal.push(`Отказано в обслуживании: ${record.name}`);
      this.events.emit('ui.tooltip', { text: `${record.name}: отказано в обслуживании`, visible: true });
      this.completeVisit();
    }
  }

  protected completeVisit(): void {
    const blocker = getVisitCompletionBlocker(this.visit);
    if (blocker || !this.visitManager.completeVisit(this.visit)) {
      this.setTitle('ВИЗИТ НЕ ЗАВЕРШЁН', { page: 'result', message: blocker ?? 'Не удалось завершить визит. Проверьте обязательные этапы обслуживания.' });
      return;
    }
    this.visitCompleted = true;
    this.visitTimerRunning = false;
    const servicePoints = calculateServicePoints(this.visitElapsedSeconds);
    this.addScore(servicePoints);
    this.nightStats.score += servicePoints;
    if (this.visit.progress.serviceAuthorized) this.nightStats.served += 1;
    else this.nightStats.refused += 1;
    this.nextVisitor();
  }

  protected nextVisitor(consumeFuel = true): void {
    if (consumeFuel) this.npc.consumeFuelForTravel(this.visitorId);
    this.seed += 1;
    const nextVisitorIsExpected = !this.nightManager.isEndRequested() && this.nightQueue.length > 0;
    this.events.emit('visitor.departed', { nextVisitor: nextVisitorIsExpected });
    if (!nextVisitorIsExpected) {
      this.nightQueue = [];
      this.closeComputer();
      this.ui.menu = null;
      this.ui.dialogue.open = false;
      if (this.nightManager.isEndRequested()) {
        this.finishNightIfReady();
      } else {
        this.state.setActivity('Ожидание окончания смены в 06:00');
      }
      return;
    }

    const nextId = this.nightQueue.shift();
    if (nextId) {
      this.setupVisitor(nextId);
      this.closeComputer();
      this.ui.menu = null;
      this.ui.dialogue.open = false;
      this.events.emit('attention.mode', { mode: 'visitor' });
      this.state.setActivity('Посетитель у окна — ожидает внимания');
    }
  }

  public startVisitTimer(): void {
    this.visitElapsedSeconds = 0;
    this.visitTimerRunning = true;
  }

  protected updateVisitorQueue(deltaSeconds: number): void {
    if (this.nightManager.isEndRequested()) return;

    this.spawnElapsedSeconds += deltaSeconds;
    if (this.spawnElapsedSeconds < this.nextSpawnTime) return;

    this.spawnElapsedSeconds = 0;
    this.nextSpawnTime = this.getRandomSpawnDelay();

    const previousVisitorId = this.nightQueue.at(-1) ?? this.visitorId;
    const queuedKillers = this.nightQueue.filter((id) => this.npc.getRecord(id)?.visitorType === 'killer').length;
    const canSpawnKiller = this.nightStats.killersAppeared + queuedKillers < MAX_KILLER_VISITS_PER_NIGHT;
    const visitor = this.npc.selectRandomVisitor(previousVisitorId, canSpawnKiller);
    this.nightQueue.push(visitor.id);

    if (this.visitCompleted) this.startNextQueuedVisitor();
  }

  private startNextQueuedVisitor(): void {
    const visitorId = this.nightQueue.shift();
    if (!visitorId) return;

    this.setupVisitor(visitorId);
    this.closeComputer();
    this.ui.menu = null;
    this.ui.dialogue.open = false;
    this.events.emit('visitor.arrived', { npcId: visitorId });
    this.events.emit('attention.mode', { mode: 'visitor' });
  }

  private getRandomSpawnDelay(): number {
    return MIN_VISITOR_SPAWN_DELAY
      + Math.random() * (MAX_VISITOR_SPAWN_DELAY - MIN_VISITOR_SPAWN_DELAY);
  }

  protected renderVisitors(): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    const state = this.npc.getState(record.id);
    this.setTitle('ПОСЕТИТЕЛИ / АКТИВНЫЙ ВИЗИТ', {
      page: 'visitors',
      cards: [{ title: record.name, details: [`${record.age} лет · ${record.residence}`, `${record.vehicle.make} ${record.vehicle.model} · ${record.vehicle.plate}`] }],
      rows: [{ label: 'Статус', value: 'Ожидает решения' }, { label: 'Доверие', value: `${state.trust}%` }, { label: 'Визитов', value: state.visitCount }],
      actions: [{ label: 'Осмотреть', action: 'inspect' }, { label: 'Задать вопросы', action: 'ask-visitor', payload: 'menu' }, { label: 'Начать разговор', action: 'dialogue' }, { label: 'Документы', action: 'documents' }],
    });
  }
}
