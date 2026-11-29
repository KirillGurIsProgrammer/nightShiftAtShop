import type { EventBus } from './EventBus';
import type { GameState } from './GameState';
import type { IdentityDocument } from '../entities/Document';
import type { FuelPumpState } from '../entities/FuelPump';
import itemData from '../data/items/items.json';
import type { ShopItem } from '../entities/Item';
import { NPCManager } from '../systems/npc/NPCManager';
import { DialogueManager, type DialogueChoice, type DialogueRuntimeState } from '../systems/dialogue/DialogueManager';
import { InspectionManager } from '../systems/inspection/InspectionManager';
import { FuelManager } from '../systems/fuel/FuelManager';
import { ShopManager } from '../systems/shop/ShopManager';
import { EconomyManager } from '../systems/economy/EconomyManager';
import { EventDirector } from '../systems/events/EventDirector';
import { SaveManager } from '../persistence/SaveManager';
import { VisitManager, type Visit } from '../systems/npc/VisitManager';
import type { GameUIState, MenuContent } from '../ui/MenuState';
import { NightManager } from '../systems/night/NightManager';
import { RuleManager } from '../systems/night/RuleManager';
import { DocumentGenerator, type ImpostorProfile } from '../systems/inspection/DocumentGenerator';
import { ImpostorGenerator } from '../systems/inspection/ImpostorGenerator';
import type { DocumentSet } from '../entities/Document';

export class Game {
  private readonly npc = new NPCManager();
  private readonly dialogue = new DialogueManager();
  private readonly inspection = new InspectionManager();
  private readonly fuel: FuelManager;
  private readonly shop: ShopManager;
  private readonly economy = new EconomyManager();
  private readonly eventDirector = new EventDirector();
  private readonly saves = new SaveManager();
  private readonly visitManager = new VisitManager();
  private readonly nightManager = new NightManager();
  private readonly ruleManager = new RuleManager();
  private readonly documentGenerator = new DocumentGenerator();
  private readonly impostorGenerator = new ImpostorGenerator();

  private visitorId = '';
  private visit!: Visit;
  private documentSet: DocumentSet | null = null;
  private impostorProfile: ImpostorProfile | null = null;
  private seed = 1701;
  private visitResolved = false;
  private dialogueNodeId = 'greeting';
  private dialogueRuntime: DialogueRuntimeState | null = null;
  private readonly dialogueHistory: string[] = [];
  private readonly journal: string[] = [];
  private nightQueue: string[] = [];
  private readonly impostorIds = new Set<string>();
  private nightStats = { visitors: 0, served: 0, refused: 0, correct: 0, wrong: 0, caught: 0, missed: 0, innocentRefused: 0, revenue: 0, expenses: 0 };
  private nextNightStarted = false;

  constructor(private readonly state: GameState, private readonly events: EventBus, private readonly ui: GameUIState) {
    const pumps: FuelPumpState[] = Array.from({ length: 5 }, (_, index) => ({
      id: index + 1,
      fuelType: index >= 3 ? 'diesel' : 'petrol',
      stock: index >= 3 ? 1100 : 1400,
      maxStock: 1600,
      state: 'working',
      available: true,
    }));
    this.fuel = new FuelManager(pumps);
    this.shop = new ShopManager(itemData as ShopItem[]);

    this.ui.onAction = (action, payload) => this.handleAction(action, payload);
    this.ui.onDialogueChoice = (choice) => this.chooseDialogue(choice);
    this.initializeNight(state.shift.night);

    events.on<{ panel: string }>('ui.open', ({ panel }) => this.openPanel(panel));
    events.on<{ app: string }>('computer.app', ({ app }) => this.openPanel(app));
  }

  update(deltaSeconds: number): void {
    const expired = this.eventDirector.update(deltaSeconds);
    expired.forEach((id) => this.journal.push(`Событие завершено: ${id}`));
    if (Math.random() < deltaSeconds * 0.008) {
      const event = this.eventDirector.attempt(Math.random(), 0.3);
      if (event) {
        this.journal.push(`Необычное событие: ${event.name}`);
        this.events.emit('game.event', { event });
      }
    }
  }

  private initializeNight(night: number): void {
    const definition = night === 1 ? this.nightManager.getNight() : this.nightManager.createNight(night);
    this.state.shift.night = definition.night;
    this.state.shift.shiftMinutes = definition.startMinutes;
    this.nightStats = { visitors: 0, served: 0, refused: 0, correct: 0, wrong: 0, caught: 0, missed: 0, innocentRefused: 0, revenue: 0, expenses: 0 };

    const rules = this.ruleManager.generate(definition.night, this.seed);
    this.ui.notices = rules.map((rule) => ({ title: rule.title, text: rule.description }));

    const records = this.npc.getRecords();
    this.nightQueue = [];
    for (let index = 0; index < definition.visitorTarget; index += 1) {
      const record = records[Math.abs(this.seed + definition.night * 7 + index * 3) % records.length];
      if (record) this.nightQueue.push(record.id);
    }
    if (this.nightQueue.length === 0 && records[0]) this.nightQueue.push(records[0].id);

    this.impostorIds.clear();
    const impostorIndex = Math.abs(this.seed + definition.night * 5) % this.nightQueue.length;
    const impostorId = this.nightQueue[impostorIndex];
    if (impostorId) this.impostorIds.add(impostorId);
    this.nightStats.visitors = this.nightQueue.length;

    const firstId = this.nightQueue.shift();
    if (firstId) this.setupVisitor(firstId);
  }

  private setupVisitor(id: string): void {
    const record = this.npc.getRecord(id);
    if (!record) return;
    this.visitorId = id;
    this.visitResolved = false;
    this.dialogueNodeId = 'greeting';
    this.dialogueRuntime = null;
    this.dialogueHistory.splice(0, this.dialogueHistory.length);
    this.impostorProfile = this.impostorIds.has(id) ? this.impostorGenerator.generate(record, this.seed, this.nightManager.getNightNumber()) : null;
    this.documentSet = this.documentGenerator.generate(record, this.nightManager.getNightNumber(), this.impostorProfile ?? undefined);

    const pumpId = this.fuel.selectPumpForFuelType(record.vehicle.fuelType, this.seed + record.name.length).id;
    this.visit = this.visitManager.create(id, pumpId, record.preferences[0] ?? null);
    this.visitManager.receiveRequest(this.visit);
    this.state.setActivity('Посетитель у окна — ожидает внимания');
  }

  private handleAction(action: string, payload?: string | number): void {
    switch (action) {
      case 'open-panel': this.openPanel(String(payload ?? '')); break;
      case 'desktop': this.openComputer(); break;
      case 'close-computer': this.closeComputer(); this.events.emit('attention.mode', { mode: 'visitor' }); break;
      case 'return-to-visitor': this.events.emit('attention.mode', { mode: 'visitor' }); break;
      case 'close-dialogue': this.ui.dialogue.open = false; break;
      case 'save': void this.save().then(() => { this.ui.saveLabel = 'Сохранено'; window.setTimeout(() => { this.ui.saveLabel = 'Сохранить'; }, 1300); }); break;
      case 'documents': this.renderDocuments(); break;
      case 'approve': this.resolveVisit('approve'); break;
      case 'refuse': this.resolveVisit('refuse'); break;
      case 'back': this.renderComputer(); break;
      case 'fuel': this.renderFuel(); break;
      case 'complete': this.completeVisit(); break;
      case 'retry-fuel': this.renderFuel(); break;
      case 'retry-shop': this.renderShop(); break;
      case 'cash': this.renderCash(); break;
      case 'select-pump': this.selectPump(Number(payload)); break;
      case 'sell-item': this.sellItem(String(payload ?? '')); break;
      case 'next': this.nextVisitor(); break;
      case 'sell': this.sellRequestedItem(); break;
      case 'inspect': this.events.emit('attention.mode', { mode: 'outside' }); break;
      case 'dialogue': this.renderDialogue(); break;
      case 'confirm': this.journal.push('Получены и подтверждены инструкции начальства'); this.renderMessenger(); break;
      case 'next-night': this.startNextNight(); break;
      default: throw new Error(`Неизвестное действие меню: ${action}`);
    }
  }

  private openPanel(name: string): void {
    if (name === 'database') this
    else if (name === 'messenger') this.renderMessenger();
    else if (name === 'cash') this.renderCash();
    else if (name === 'visitor') this.startDialogue();
    else if (name === 'visitors') this.renderVisitors();
  }

  private setTitle(title: string, content: Omit<MenuContent, 'title'>): void {
    this.ui.computerOpen = true;
    this.ui.computerFocused = true;
    this.ui.menu = { ...content, title, page: content.page };
  }

  private renderComputer(): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    this.state.setActivity('Проверка базы данных');
    this.setTitle('База данных — посетители', {
      page: 'database',
      cards: [{ title: record.name, details: [`${record.age} лет · ${record.residence}`, `Профессия: ${record.profession}`, `Автомобиль: ${record.vehicle.make} ${record.vehicle.model}, ${record.vehicle.color}`, `Номер: ${record.vehicle.plate}`] }],
      actions: [{ label: 'Проверить документы', action: 'documents' }],
    });
  }

  private getDocuments(): IdentityDocument[] {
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

  private renderDocuments(): void {
    this.visitManager.beginInspection(this.visit);
    this.state.setActivity('Сверка документов');
    const documents = this.getDocuments();
    this.setTitle('Документы посетителя', {
      page: 'documents',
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
      actions: [{ label: 'Разрешить', action: 'approve' }, { label: 'Отказать', action: 'refuse', danger: true }, { label: 'Назад', action: 'back' }],
    });
  }

  private resolveVisit(decision: 'approve' | 'refuse'): void {
    if (this.visitResolved) return;
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    const result = this.inspection.evaluate(record, this.getDocuments(), decision);
    this.visitResolved = true;
    this.visitManager.completeInspection(this.visit);

    if (result.correct) {
      this.nightStats.correct += 1;
      if (decision === 'refuse' && this.impostorProfile) this.nightStats.caught += 1;
      this.economy.adjustReputation(2);
      this.npc.adjustRelationship(record.id, 3);
    } else {
      this.nightStats.wrong += 1;
      if (decision === 'approve' && this.impostorProfile) this.nightStats.missed += 1;
      if (decision === 'refuse' && !this.impostorProfile) this.nightStats.innocentRefused += 1;
      this.nightStats.expenses += 150;
      this.economy.addExpense('fines', 150);
      this.economy.adjustReputation(-4);
      this.npc.adjustRelationship(record.id, -6);
    }

    if (decision === 'approve') {
      this.visitManager.makeDecision(this.visit, true);
      this.setTitle('Решение: РАЗРЕШЕНО', { page: 'result', message: `Автомобиль допущен к заправке на колонке ${this.visit.pumpId}.`, actions: [{ label: 'Начать заправку', action: 'fuel' }] });
    } else {
      this.visitManager.makeDecision(this.visit, false, 'Игрок отказал в обслуживании');
      this.visitManager.completePayment(this.visit);
      this.setTitle('Решение: ОТКАЗ', { page: 'result', message: 'Причина сохранена в визите.', actions: [{ label: 'Завершить визит', action: 'complete' }] });
    }
  }

  private renderDialogue(): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    if (!this.dialogueRuntime) {
      const npcState = this.npc.getState(record.id);
      this.dialogueRuntime = { visitCount: npcState.visitCount, relationship: npcState.relationship, trust: npcState.trust, suspicion: npcState.suspicion, knownFacts: [...npcState.knownFacts], storyFlags: [...npcState.storyFlags], usedQuestions: [] };
    }
    const node = this.dialogue.getNode(this.dialogueNodeId);
    if (!node) return;
    const choices = this.dialogue.getAvailableChoices(node.id, this.dialogueRuntime);
    const item = this.visit.purchaseItemId ? this.shop.getItems().find((candidate) => candidate.id === this.visit.purchaseItemId) : undefined;
    const requestText = this.dialogueNodeId === 'greeting'
      ? `Добрый вечер. Мне, пожалуйста, полный бак на колонке ${this.visit.pumpId}.${item ? ` Также нужен товар: ${item.name}.` : ''}`
      : node.npcText;
    this.visitManager.startConversation(this.visit);
    this.state.setActivity('Разговор с посетителем');
    this.ui.dialogue = { open: true, name: record.name, text: requestText, history: [...this.dialogueHistory], choices };
  }

  private chooseDialogue(choice: DialogueChoice): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record || !this.dialogueRuntime) return;
    this.dialogue.applyChoice(choice, this.dialogueRuntime);
    this.visitManager.completeConversation(this.visit);
    const npcState = this.npc.getState(record.id);
    npcState.relationship = this.dialogueRuntime.relationship;
    npcState.trust = this.dialogueRuntime.trust;
    npcState.suspicion = this.dialogueRuntime.suspicion;
    npcState.knownFacts = [...this.dialogueRuntime.knownFacts];
    npcState.storyFlags = [...this.dialogueRuntime.storyFlags];
    this.dialogueHistory.push(`Игрок: ${choice.text}`);

    if (choice.isEnding || choice.nextNodeId === 'documents') {
      this.dialogueHistory.push('Посетитель передал документы для проверки.');
      this.ui.dialogue.open = false;
      this.openComputer();
      this.renderDocuments();
      return;
    }
    if (choice.nextNodeId) {
      this.dialogueNodeId = choice.nextNodeId;
      const nextNode = this.dialogue.getNode(choice.nextNodeId);
      if (nextNode) {
        this.dialogueHistory.push(`Посетитель: ${nextNode.npcText}`);
        this.renderDialogue();
      }
    }
  }

  private renderFuel(): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record || !this.visit.progress.serviceAuthorized) return;
    const tankNeeded = Math.ceil(record.vehicle.tankCapacity - record.vehicle.fuelLevel);
    this.visitManager.startFueling(this.visit);
    this.state.setActivity('Заправка автомобиля');
    this.setTitle('ЗАПРАВКА / КОЛОНКИ', {
      page: 'fuel',
      message: `Запрос посетителя: колонка ${this.visit.pumpId} · Нужно: ${tankNeeded} л`,
      entryAction: 'select-pump',
      entries: this.fuel.getPumps().map((pump) => ({ id: String(pump.id), title: `КОЛОНКА ${pump.id}`, detail: `${pump.fuelType === 'diesel' ? 'Дизель' : 'Бензин'} · ${pump.stock} л` })),
    });
  }

  private selectPump(pumpId: number): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    const tankNeeded = Math.ceil(record.vehicle.tankCapacity - record.vehicle.fuelLevel);

    if (pumpId !== this.visit.pumpId) {
      this.economy.adjustReputation(-3);
      this.nightStats.expenses += 100;
      this.economy.addExpense('fines', 100);
      this.ui.computerBalance = this.economy.record.balance;
      this.setTitle('ЗАПРАВКА / НЕВЕРНАЯ КОЛОНКА', { page: 'result', message: `Посетитель просил колонку ${this.visit.pumpId}. Репутация снижена.`, actions: [{ label: 'Повторить', action: 'retry-fuel' }] });
      return;
    }

    const result = this.fuel.dispense(pumpId, record.vehicle.fuelType, record.vehicle.tankCapacity, record.vehicle.fuelLevel, tankNeeded);
    if (!result.success) {
      if (result.reason === 'wrong_fuel' || result.reason === 'broken') {
        this.economy.adjustReputation(-3);
        this.nightStats.expenses += 100;
        this.economy.addExpense('fines', 100);
        this.ui.computerBalance = this.economy.record.balance;
      }
      this.setTitle('ЗАПРАВКА / ОШИБКА', { page: 'result', message: `Причина: ${result.reason ?? 'ошибка'}.`, actions: [{ label: 'Повторить', action: 'retry-fuel' }] });
      return;
    }
    record.vehicle.fuelLevel += result.liters;
    this.economy.addRevenue(result.cost);
    this.nightStats.revenue += result.cost;
    this.state.shift.money = this.economy.record.balance;
    this.visitManager.finishFueling(this.visit);

    if (this.visit.purchaseItemId) {
      this.setTitle('ЗАПРАВКА / ЗАВЕРШЕНО', { page: 'result', message: `Выдано ${result.liters} л. Сумма: ${result.cost} ₽.`, actions: [{ label: 'Оформить товар', action: 'cash' }] });
    } else {
      this.visit.progress.paymentCompleted = true;
      this.visitManager.completePayment(this.visit);
      this.setTitle('ЗАПРАВКА / ЗАВЕРШЕНО', { page: 'result', message: `Выдано ${result.liters} л. Оплата: ${result.cost} ₽.`, actions: [{ label: 'Завершить обслуживание', action: 'complete' }] });
    }
  }

  private renderShop(): void {
    this.state.setActivity('Продажа товаров');
    this.setTitle('МАГАЗИН / НОВАЯ ПРОДАЖА', {
      page: 'shop', entryAction: 'sell-item',
      entries: this.shop.getItems().map((item) => ({ id: item.id, title: item.name, detail: `${item.salePrice} ₽ · остаток ${item.stock}`, disabled: item.stock <= 0 })),
      actions: [{ label: 'Завершить визит', action: 'next' }],
    });
  }

  private sellItem(itemId: string): void {
    const itemBefore = this.shop.getItems().find((item) => item.id === itemId);
    const result = this.shop.sell(itemId, 1);
    if (!result.success) {
      this.setTitle('МАГАЗИН / НЕДОСТУПНО', { page: 'result', message: 'Товар закончился или не найден.', actions: [{ label: 'Назад', action: 'retry-shop' }] });
      return;
    }
    this.economy.addRevenue(result.cost);
    this.nightStats.revenue += result.cost;
    this.state.shift.money = this.economy.record.balance;
    this.journal.push(`Продан товар: ${itemBefore?.name ?? itemId}`);
    this.renderShop();
  }

  private renderCash(): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;

    const pump = this.fuel.getPump(this.cashPumpId);
    const requested = this.shop.getItems().find((item) => item.id === this.visit.purchaseItemId);
    const selectedItem = this.shop.getItems().find((item) => item.id === this.cashItemId);

    this.setTitle('КАССА / ОБСЛУЖИВАНИЕ', {
      page: 'cash',
      cards: [
        { title: 'ТОПЛИВО', details: [`Колонка: ${this.cashPumpId}`, `Тип: ${pump?.fuelType === 'diesel' ? 'Дизель' : 'Бензин'}`, `Заправить: ${this.cashLiters} л`] },
        { title: 'ТОВАР', details: [selectedItem ? `${selectedItem.name} · ${selectedItem.salePrice} ₽ · остаток ${selectedItem.stock}` : 'Товар не выбран'] },
        { title: 'ЗАПРОС ПОСЕТИТЕЛЯ', details: [`${requested?.name ?? 'Без товара'} · ${requested?.salePrice ?? 0} ₽`] },
      ],
      rows: [{ label: 'Посетитель', value: record.name }, { label: 'Баланс', value: `${this.economy.record.balance} ₽` }],
      entries: this.shop.getItems().map((item) => ({ id: item.id, title: item.name, detail: `${item.salePrice} ₽ · остаток ${item.stock}`, disabled: item.stock <= 0 })),
      entryAction: 'cash-select-item',
      actions: [
        { label: 'Колонка 1', action: 'cash-select-pump', payload: 1 },
        { label: 'Колонка 2', action: 'cash-select-pump', payload: 2 },
        { label: 'Колонка 3', action: 'cash-select-pump', payload: 3 },
        { label: 'Колонка 4', action: 'cash-select-pump', payload: 4 },
        { label: '10 л', action: 'cash-set-liters', payload: 10 },
        { label: '20 л', action: 'cash-set-liters', payload: 20 },
        { label: 'Полный бак', action: 'cash-set-liters', payload: 999 },
        { label: 'Выдать топливо', action: 'cash-fuel' },
        { label: 'Продать товар', action: 'cash-sell', disabled: !selectedItem || selectedItem.stock <= 0 },
        { label: 'Завершить обслуживание', action: 'complete', disabled: !this.visit.progress.purchaseCompleted },
      ],
    });
  }

  private sellRequestedItem(): void {
    const requested = this.shop.getItems().find((item) => item.id === this.visit.purchaseItemId);
    if (!requested || this.visit.progress.purchaseCompleted) return;
    const sale = this.shop.sell(requested.id, 1);
    if (!sale.success) return;
    this.economy.addRevenue(sale.cost);
    this.nightStats.revenue += sale.cost;
    this.state.shift.money = this.economy.record.balance;
    this.visitManager.completePurchase(this.visit);
    this.visitManager.completePayment(this.visit);
    this.journal.push(`Посетитель приобрёл товар: ${requested.name}`);
    this.renderCash();
  }

  private performCashFuel(): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record || !this.visit.progress.serviceAuthorized) return;

    const pump = this.fuel.getPump(this.cashPumpId);
    if (!pump || pump.fuelType !== record.vehicle.fuelType || this.cashPumpId !== this.visit.pumpId) {
      this.economy.adjustReputation(-3);
      this.nightStats.expenses += 100;
      this.economy.addExpense('fines', 100);
      this.ui.computerBalance = this.economy.record.balance;
      this.setTitle('КАССА / ОШИБКА ОБСЛУЖИВАНИЯ', { page: 'result', message: 'Неправильная колонка или тип топлива. Репутация снижена.', actions: [{ label: 'Вернуться в кассу', action: 'cash' }] });
      return;
    }

    const tankNeeded = Math.ceil(record.vehicle.tankCapacity - record.vehicle.fuelLevel);
    const result = this.fuel.dispense(this.cashPumpId, record.vehicle.fuelType, record.vehicle.tankCapacity, record.vehicle.fuelLevel, Math.min(this.cashLiters, tankNeeded));
    if (!result.success) {
      this.setTitle('КАССА / ТОПЛИВО НЕДОСТУПНО', { page: 'result', message: 'Выдача топлива невозможна.', actions: [{ label: 'Вернуться в кассу', action: 'cash' }] });
      return;
    }

    record.vehicle.fuelLevel += result.liters;
    this.economy.addRevenue(result.cost);
    this.nightStats.revenue += result.cost;
    this.state.shift.money = this.economy.record.balance;
    this.ui.computerBalance = this.economy.record.balance;
    this.visitManager.finishFueling(this.visit);

    if (this.visit.purchaseItemId) {
      this.setTitle('КАССА / ТОПЛИВО ВЫДАНО', { page: 'result', message: `Колонка ${this.cashPumpId} · ${result.liters} л · ${result.cost} ₽.`, actions: [{ label: 'Оформить товар', action: 'cash' }] });
    } else {
      this.visit.progress.paymentCompleted = true;
      this.visitManager.completePayment(this.visit);
      this.setTitle('КАССА / ОБСЛУЖИВАНИЕ ЗАВЕРШЕНО', { page: 'result', message: `Выдано ${result.liters} л на сумму ${result.cost} ₽.`, actions: [{ label: 'Завершить визит', action: 'complete' }] });
    }
  }

  private sellSelectedItem(): void {
    if (!this.cashItemId) {
      this.setTitle('КАССА / ТОВАР НЕ ВЫБРАН', { page: 'result', message: 'Выберите товар из списка магазина.', actions: [{ label: 'Вернуться в кассу', action: 'cash' }] });
      return;
    }
    const item = this.shop.getItems().find((candidate) => candidate.id === this.cashItemId);
    if (!item) return;
    const sale = this.shop.sell(item.id, 1);
    if (!sale.success) {
      this.setTitle('КАССА / НЕТ ТОВАРА', { page: 'result', message: 'Выбранный товар закончился.', actions: [{ label: 'Вернуться в кассу', action: 'cash' }] });
      return;
    }
    this.economy.addRevenue(sale.cost);
    this.nightStats.revenue += sale.cost;
    this.state.shift.money = this.economy.record.balance;
    this.ui.computerBalance = this.economy.record.balance;
    this.visitManager.completePurchase(this.visit);
    this.visitManager.completePayment(this.visit);
    this.journal.push(`Через кассу продан товар: ${item.name}`);
    this.renderCash();
  }

  private completeVisit(): void {
    if (!this.visitManager.completeVisit(this.visit)) {
      this.setTitle('ВИЗИТ НЕ ЗАВЕРШЁН', { page: 'result', message: 'Есть обязательные действия: решение, заправка, товар или оплата.' });
      return;
    }
    if (this.visit.progress.serviceAuthorized) this.nightStats.served += 1;
    else this.nightStats.refused += 1;
    this.nextVisitor();
  }

  private nextVisitor(): void {
    this.npc.consumeFuelForTravel(this.visitorId);
    this.seed += 1;
    if (this.nightQueue.length === 0) {
      this.renderNightReport();
      return;
    }
    const nextId = this.nightQueue.shift();
    if (nextId) this.setupVisitor(nextId);
  }

  private renderVisitors(): void {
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

  private renderMessenger(): void {
    this.setTitle('СООБЩЕНИЯ / НАЧАЛЬСТВО', {
      page: 'messenger',
      cards: [{ title: '02:14 · Начальство', details: ['Сверяйте номер автомобиля с документами. При несоответствии не обслуживайте.'] }, { title: '02:21 · Диспетчер', details: ['Не передавайте сведения о посетителях по личным каналам.'] }],
      actions: [{ label: 'Подтвердить инструкции', action: 'confirm' }],
    });
  }

  private renderNightReport(): void {
    const report = {
      night: this.nightManager.getNightNumber(),
      visitors: this.nightStats.visitors,
      served: this.nightStats.served,
      refused: this.nightStats.refused,
      correctDecisions: this.nightStats.correct,
      wrongDecisions: this.nightStats.wrong,
      impostorsCaught: this.nightStats.caught,
      impostorsMissed: this.nightStats.missed,
      profit: this.nightStats.revenue - this.nightStats.expenses,
    };
    this.setTitle(`ОТЧЁТ ПО СМЕНЕ · НОЧЬ ${report.night}`, {
      page: 'night-report',
      rows: [{ label: 'Посетителей', value: report.visitors }, { label: 'Обслужено', value: report.served }, { label: 'Отказов', value: report.refused }, { label: 'Верных решений', value: report.correctDecisions }, { label: 'Ошибочных решений', value: report.wrongDecisions }, { label: 'Самозванцев обнаружено', value: report.impostorsCaught }, { label: 'Самозванцев пропущено', value: report.impostorsMissed }, { label: 'Прибыль', value: `${report.profit} ₽` }],
      actions: [{ label: 'Начать следующую ночь', action: 'next-night' }],
    });
  }

  private startNextNight(): void {
    if (this.nextNightStarted) return;
    this.nextNightStarted = true;
    if (this.ui.menu?.page === 'night-report' && this.ui.menu.actions) {
      this.ui.menu.actions = this.ui.menu.actions.map((action) => action.action === 'next-night' ? { ...action, disabled: true } : action);
    }
    const next = this.nightManager.startNextNight();
    this.initializeNight(next.night);
  }

  async save(): Promise<void> {
    await this.saves.createSave({
      version: 2,
      seed: this.seed,
      night: this.state.shift.night,
      shiftMinutes: this.state.shift.shiftMinutes,
      money: this.economy.record.balance,
      npcStates: this.npc.exportStates(),
      activeVisit: this.visit,
      dialogueNodeId: this.dialogueNodeId,
      dialogueHistory: [...this.dialogueHistory],
      storyFlags: this.journal.filter((entry) => entry.includes('ошиб')),
      journal: [...this.journal],
      settings: {},
      activeRules: this.ruleManager.getActiveRules(),
      nightQueue: [...this.nightQueue],
      impostorIds: [...this.impostorIds],
      nightStats: { visitors: this.nightStats.visitors, served: this.nightStats.served, refused: this.nightStats.refused, correct: this.nightStats.correct, wrong: this.nightStats.wrong, caught: this.nightStats.caught, missed: this.nightStats.missed, innocentRefused: this.nightStats.innocentRefused, revenue: this.nightStats.revenue, expenses: this.nightStats.expenses },
      savedAt: new Date().toISOString(),
    });
  }

  async load(): Promise<boolean> {
    const save = await this.saves.loadSave();
    if (!save) return false;
    this.seed = save.seed;
    this.state.shift.night = save.night;
    this.state.shift.shiftMinutes = save.shiftMinutes;
    this.state.shift.money = save.money;
    this.economy.record.balance = save.money;
    this.npc.restoreStates(save.npcStates as never[]);

    if (save.activeVisit && typeof save.activeVisit === 'object') {
      const restored = save.activeVisit as Visit;
      if (this.npc.getRecord(restored.npcId)) {
        this.visitorId = restored.npcId;
        this.visit = restored;
      }
    }
    if (typeof save.dialogueNodeId === 'string') this.dialogueNodeId = save.dialogueNodeId;
    if (Array.isArray(save.dialogueHistory)) this.dialogueHistory.splice(0, this.dialogueHistory.length, ...(save.dialogueHistory as string[]));
    if (Array.isArray(save.nightQueue)) this.nightQueue = save.nightQueue as string[];
    if (Array.isArray(save.impostorIds)) {
      this.impostorIds.clear();
      (save.impostorIds as string[]).forEach((id) => this.impostorIds.add(id));
    }
    if (save.nightStats) {
      this.nightStats.visitors = Number(save.nightStats.visitors ?? 0);
      this.nightStats.served = Number(save.nightStats.served ?? 0);
      this.nightStats.refused = Number(save.nightStats.refused ?? 0);
      this.nightStats.correct = Number(save.nightStats.correct ?? 0);
      this.nightStats.wrong = Number(save.nightStats.wrong ?? 0);
      this.nightStats.caught = Number(save.nightStats.caught ?? 0);
      this.nightStats.missed = Number(save.nightStats.missed ?? 0);
      this.nightStats.innocentRefused = Number(save.nightStats.innocentRefused ?? 0);
      this.nightStats.revenue = Number(save.nightStats.revenue ?? 0);
      this.nightStats.expenses = Number(save.nightStats.expenses ?? 0);
    }

    const record = this.npc.getRecord(this.visitorId);
    if (record) {
      this.impostorProfile = this.impostorIds.has(record.id)
        ? this.impostorGenerator.generate(record, this.seed, this.nightManager.getNightNumber())
        : null;
      this.documentSet = this.documentGenerator.generate(record, this.nightManager.getNightNumber(), this.impostorProfile ?? undefined);
      this.renderComputer();
    }
    return true;
  }

  private askVisitor(question: string): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;

    if (question === 'menu') {
      this.setTitle('ЛОГ ДОПРОСА / АКТИВНЫЙ ВИЗИТ', {
        page: 'interrogation',
        rows: [{ label: 'Посетитель', value: record.name }, { label: 'Записей в логе', value: this.dialogueHistory.length }],
        cards: [{ title: 'ЖУРНАЛ ОБЩЕНИЯ', details: this.dialogueHistory.length ? this.dialogueHistory.slice(-8) : ['Пока вопросов не задавалось.'] }],
        actions: [
          { label: 'Как вас зовут?', action: 'ask-visitor', payload: 'name' },
          { label: 'Откуда вы?', action: 'ask-visitor', payload: 'origin' },
          { label: 'Куда направляетесь?', action: 'ask-visitor', payload: 'destination' },
          { label: 'Кому принадлежит авто?', action: 'ask-visitor', payload: 'owner' },
          { label: 'На каком автомобиле?', action: 'ask-visitor', payload: 'vehicle' },
          { label: 'Назад к визиту', action: 'back' },
        ],
      });
      return;
    }

    let answer = '';
    if (question === 'name') answer = this.impostorProfile?.type === 'borrowed-identity' ? this.impostorProfile.legendName : record.name;
    else if (question === 'origin') answer = `Я ехал из района «${record.residence}».`;
    else if (question === 'destination') answer = 'Следующая остановка — Сосновка.';
    else if (question === 'owner') answer = this.impostorProfile?.type === 'borrowed-identity' ? `Машина принадлежит ${this.impostorProfile.legendName}.` : `Автомобиль оформлен на ${record.name}.`;
    else if (question === 'vehicle') answer = `${record.vehicle.make} ${record.vehicle.model}, номер ${record.vehicle.plate}, цвет ${record.vehicle.color}.`;

    if (answer) {
      this.dialogueHistory.push(`Вопрос: ${question}`);
      this.dialogueHistory.push(`Ответ: ${answer}`);
    }
    this.askVisitor('menu');
  }
}
