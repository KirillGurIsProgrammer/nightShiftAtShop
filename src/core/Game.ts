import type { EventBus } from './EventBus';
import type { GameState } from './GameState';
import type { IdentityDocument } from '../entities/Document';
import type { ShopItem } from '../entities/Item';
import type { FuelPumpState } from '../entities/FuelPump';
import itemData from '../data/items/items.json';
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
import { NightManager, type NightReport } from '../systems/night/NightManager';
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
  private visitorId: string;
  private dialogueNodeId = 'greeting';
  private visitResolved = false;
  private readonly journal: string[] = [];
  private seed = 1701;
  private dialogueRuntime: DialogueRuntimeState | null = null;
  private readonly dialogueHistory: string[] = [];
  private readonly visitManager = new VisitManager();
  private readonly nightManager = new NightManager();
  private readonly ruleManager = new RuleManager();
  private readonly documentGenerator = new DocumentGenerator();
  private readonly impostorGenerator = new ImpostorGenerator();
  private visit!: Visit;
  private documentSet: DocumentSet | null = null;
  private impostorProfile: ImpostorProfile | null = null;
  private nightVisitorQueue: string[] = [];
  private readonly impostorIds = new Set<string>();
  private nightVisitors = 0;
  private nightServed = 0;
  private nightRefused = 0;
  private nightCorrect = 0;
  private nightWrong = 0;
  private nightImpostorsCaught = 0;
  private nightImpostorsMissed = 0;
  private nightInnocentWronglyRefused = 0;
  private nightRevenue = 0;
  private nightExpenses = 0;

  constructor(
    private readonly state: GameState,
    private readonly events: EventBus,
    private readonly ui: GameUIState,
  ) {
    this.syncComputerBalance();
    this.ui.onAction = (action, payload) => this.handleMenuAction(action, payload);
    this.ui.onDialogueChoice = (choice) => this.chooseDialogue(choice);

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
    const visitor = this.npc.selectVisitor(state.shift.night, this.seed);
    this.visitorId = visitor.id;
    const pumpId = this.fuel.selectPumpForFuelType(visitor.vehicle.fuelType, this.seed + visitor.name.length).id;
    this.visit = this.visitManager.create(visitor.id, pumpId, visitor.preferences[0] ?? null);
    this.visitManager.receiveRequest(this.visit);

    this.initializeNight(state.shift.night);

    events.on<{ panel: string }>('ui.open', ({ panel }) => this.openPanel(panel));
    events.on<{ app: string }>('computer.app', ({ app }) => this.openPanel(app));
  }

  /*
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

    if (this.nightManager.shouldEndByTime(this.state.shift.shiftMinutes) && !this.nightManager.isEndRequested()) {    if (this.nightManager.shouldEndByTime(this.state.shift.shiftMinutes) && !this.nightManager.isEndRequested()) {
      this.nightManager.requestEnd();
      this.renderNightReport();tReport();
    }
  }

  private handleMenuAction(action: string, payload?: string | number): void {ction(action: string, payload?: string | number): void {
    switch (action) {
      case 'open-panel':en-panel':
        this.openPanel(String(payload ?? ''));g(payload ?? ''));
        break;
      case 'desktop':
        this.openComputer();penComputer();
        break;
      case 'close-computer':
        this.closeComputer();loseComputer();
        this.events.emit('attention.mode', { mode: 'visitor' });tention.mode', { mode: 'visitor' });
        break;
      case 'return-to-visitor':turn-to-visitor':
        this.events.emit('attention.mode', { mode: 'visitor' });s.emit('attention.mode', { mode: 'visitor' });
        break;
      case 'close-dialogue':
        this.ui.dialogue.open = false;
        break;ak;
      case 'save':ve':
        void this.save().then(() => {).then(() => {
          this.ui.saveLabel = 'Сохранено';Сохранено';
          window.setTimeout(() => { this.ui.saveLabel = 'Сохранить'; }, 1300);ow.setTimeout(() => { this.ui.saveLabel = 'Сохранить'; }, 1300);
        });
        break;
      case 'documents':cuments':
        this.renderDocuments();ocuments();
        break;
      case 'approve':prove':
        this.resolveVisit('approve');veVisit('approve');
        break;
      case 'refuse':fuse':
        this.resolveVisit('refuse');veVisit('refuse');
        break;
      case 'back':ck':
        this.renderComputer();puter();
        break;
      case 'fuel':el':
        this.renderFuel(););
        break;
      case 'complete':mplete':
        this.completeActiveVisit();iveVisit();
        break;
      case 'retry-fuel':try-fuel':
        this.renderFuel();rFuel();
        break;
      case 'retry-shop':try-shop':
        this.renderShop();;
        break;
      case 'cash':sh':
        this.renderCash();();
        break;
      case 'select-pump':lect-pump':
        this.selectPump(Number(payload));tPump(Number(payload));
        break;
      case 'sell-item':ll-item':
        this.sellItem(String(payload ?? ''));tem(String(payload ?? ''));
        break;
      case 'next':xt':
        this.nextVisitor();tor();
        break;
      case 'sell':ll':
        this.sellRequestedItem();stedItem();
        break;
      case 'inspect':spect':
        this.events.emit('attention.mode', { mode: 'outside' });mit('attention.mode', { mode: 'outside' });
        break;
      case 'dialogue':
        this.renderDialogue();enderDialogue();
        break;
      case 'confirm':
        this.journal.push('Получены и подтверждены инструкции начальства');ournal.push('Получены и подтверждены инструкции начальства');
        this.renderMessenger();enderMessenger();
        break;
      case 'next-night': case 'next-night':
        this.startNextNight();     this.startNextNight();
        break;        break;
      default:
        throw new Error(`Неизвестное действие меню: ${action}`);on}`);
    } }
  }  }

  private syncComputerBalance(): void {
    this.ui.computerBalance = this.economy.record.balance;
  }

  private openPanel(name: string): void {
    if (name === 'database') this.renderComputer(); if (name === 'database') this.renderComputer();
    else if (name === 'messenger') this.renderMessenger();    else if (name === 'messenger') this.renderMessenger();
    else if (name === 'cash') this.renderCash();
    else if (name === 'visitor') this.startDialogue(); this.startDialogue();
    else if (name === 'visitors') this.renderVisitors();his.renderVisitors();
  }

  private setTitle(title: string, content: Omit<MenuContent, 'title'>): void {  private setTitle(title: string, content: Omit<MenuContent, 'title'>): void {
    this.ui.computerOpen = true;
    this.ui.computerFocused = true;
    this.ui.menu = { ...content, title, page: content.page };content, title, page: content.page };
  }

  private renderComputer(): void {r(): void {
    const record = this.npc.getRecord(this.visitorId);d = this.npc.getRecord(this.visitorId);
    if (!record) return;
    this.state.setActivity('Проверка базы данных');Activity('Проверка базы данных');
    this.setTitle('База данных — посетители', {
      page: 'database',
      cards: [{
        title: record.name,
        details: [tails: [
          `${record.age} лет · ${record.residence}`, `${record.age} лет · ${record.residence}`,
          `Профессия: ${record.profession}`,
          `Автомобиль: ${record.vehicle.make} ${record.vehicle.model}, ${record.vehicle.color}`,   `Автомобиль: ${record.vehicle.make} ${record.vehicle.model}, ${record.vehicle.color}`,
          `Номер: ${record.vehicle.plate}`,       `Номер: ${record.vehicle.plate}`,
        ],        ],
      }],
      actions: [{ label: 'Проверить документы', action: 'documents' }],роверить документы', action: 'documents' }],
    });
  }

  private documents(): IdentityDocument[] {t[] {
    if (this.documentSet) {
      return [
        this.documentSet.identity,this.documentSet.identity,
        this.documentSet.license,   this.documentSet.license,
        this.documentSet.registration,        this.documentSet.registration,
        this.documentSet.insurance,
        ...(this.documentSet.temporary ? [this.documentSet.temporary] : []),t.temporary ? [this.documentSet.temporary] : []),
      ];
    }

    const record = this.npc.getRecord(this.visitorId);
    if (!record) return []; (!record) return [];
    return [ return [
      { id: 'license', type: 'license', ownerName: record.name, plate: record.vehicle.plate, vehicleModel: `${record.vehicle.make} ${record.vehicle.model}`, licenseCategory: record.documents.licenseCategory, expiryDate: record.documents.      { id: 'license', type: 'license', ownerName: record.name, plate: record.vehicle.plate, vehicleModel: `${record.vehicle.make} ${record.vehicle.model}`, licenseCategory: record.documents.licenseCategory, expiryDate: record.documents.
      { id: 'registration', type: 'registration', ownerName: record.name, plate: record.vehicle.plate, vehicleModel: `${record.vehicle.make} ${record.vehicle.model}`, licenseCategory: record.documents.licenseCategory, expiryDate: '2028-10-01', photoMatches: true },registration', ownerName: record.name, plate: record.vehicle.plate, vehicleModel: `${record.vehicle.make} ${record.vehicle.model}`, licenseCategory: record.documents.licenseCategory, expiryDate: '2028-10-01', photoMatches: true },
      { id: 'insurance', type: 'insurance', ownerName: record.name, plate: record.vehicle.plate, vehicleModel: `${record.vehicle.make} ${record.vehicle.model}`, licenseCategory: record.documents.licenseCategory, expiryDate: record.documents.insuranceExpiry, photoMatches: true },ce', ownerName: record.name, plate: record.vehicle.plate, vehicleModel: `${record.vehicle.make} ${record.vehicle.model}`, licenseCategory: record.documents.licenseCategory, expiryDate: record.documents.insuranceExpiry, photoMatches: true },
    ];
  }

  private renderDocuments(): void {
    const documents = this.documents();
    this.visitManager.beginInspection(this.visit);
    this.state.setActivity('Сверка документов');
    this.setTitle('Документы посетителя', {
      page: 'documents',
      documents: documents.map((document) => ({ts.map((document) => ({
        title: document.type === 'identity' ? 'Удостоверение личности'tity' ? 'Удостоверение личности'
          : document.type === 'license' ? 'Водительское удостоверение''license' ? 'Водительское удостоверение'
          : document.type === 'registration' ? 'Регистрационные документы' ? 'Регистрационные документы'
          : document.type === 'temporary' ? 'Временное удостоверение'' ? 'Временное удостоверение'
          : 'Страховка',овка',
        ownerName: document.ownerName,
        plate: document.plate,
        vehicleModel: document.vehicleModel,
        expiryDate: document.expiryDate,
        details: [
          ...(document.documentNumber ? [`Номер: ${document.documentNumber}`] : []), []),
          ...(document.issuingAuthority ? [`Орган выдачи: ${document.issuingAuthority}`] : []),
          ...(document.dateOfBirth ? [`Дата рождения: ${document.dateOfBirth}`] : []),...(document.dateOfBirth ? [`Дата рождения: ${document.dateOfBirth}`] : []),
          ...(document.issueDate ? [`Выдано: ${document.issueDate}`] : []),...(document.issueDate ? [`Выдано: ${document.issueDate}`] : []),
          ...(document.vin ? [`VIN: ${document.vin}`] : []),cument.vin ? [`VIN: ${document.vin}`] : []),
          ...(document.vehicleColor ? [`Цвет: ${document.vehicleColor}`] : []),cument.vehicleColor}`] : []),
          ...(document.restrictions?.length ? [`Ограничения: ${document.restrictions.join(', ')}`] : []),{document.restrictions.join(', ')}`] : []),
        ],
      })),),
      actions: [   actions: [
        { label: 'Разрешить', action: 'approve' },     { label: 'Разрешить', action: 'approve' },
        { label: 'Отказать', action: 'refuse', danger: true },        { label: 'Отказать', action: 'refuse', danger: true },
        { label: 'Назад', action: 'back' },
      ],
    });
  }

  private resolveVisit(decision: 'approve' | 'refuse'): void {n: 'approve' | 'refuse'): void {
    if (this.visitResolved) return;
    const record = this.npc.getRecord(this.visitorId);    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    const result = this.inspection.evaluate(record, this.documents(), decision);ction.evaluate(record, this.documents(), decision);
    this.visitResolved = true;
    this.visitManager.completeInspection(this.visit);itManager.completeInspection(this.visit);

    if (result.correct) {
      this.nightCorrect += 1;
      if (decision === 'refuse' && this.impostorProfile) this.nightImpostorsCaught += 1;&& this.impostorProfile) this.nightImpostorsCaught += 1;
      this.economy.adjustReputation(2);
      this.npc.adjustRelationship(record.id, 3);
    } else {
      this.nightWrong += 1; this.nightWrong += 1;
      if (decision === 'approve' && this.impostorProfile) this.nightImpostorsMissed += 1;' && this.impostorProfile) this.nightImpostorsMissed += 1;
      if (decision === 'refuse' && !this.impostorProfile) this.nightInnocentWronglyRefused += 1;      if (decision === 'refuse' && !this.impostorProfile) this.nightInnocentWronglyRefused += 1;
      this.nightExpenses += 150;
      this.economy.addExpense('fines', 150);
      this.economy.adjustReputation(-4);
      this.npc.adjustRelationship(record.id, -6);
    }
    this.syncComputerBalance();lance();

    if (decision === 'approve') {
      this.visitManager.makeDecision(this.visit, true);s.visitManager.makeDecision(this.visit, true);
      this.setTitle('Решение: РАЗРЕШЕНО', {etTitle('Решение: РАЗРЕШЕНО', {
        page: 'result',
        message: `Автомобиль допущен к заправке на колонке ${this.visit.pumpId}.`,олонке ${this.visit.pumpId}.`,
        actions: [{ label: 'Начать заправку', action: 'fuel' }],авку', action: 'fuel' }],
      });
    } else {
      this.visitManager.makeDecision(this.visit, false, 'Игрок отказал в обслуживании');ал в обслуживании');
      this.visitManager.completePayment(this.visit);s.visitManager.completePayment(this.visit);
      this.setTitle('Решение: ОТКАЗ', { this.setTitle('Решение: ОТКАЗ', {
        page: 'result',     page: 'result',
        message: 'Причина сохранена в визите. Посетитель может покинуть окно.',        message: 'Причина сохранена в визите. Посетитель может покинуть окно.',
        actions: [{ label: 'Завершить визит', action: 'complete' }],ить визит', action: 'complete' }],
      });
    }
  }

  private renderDialogue(): void {id {
    const record = this.npc.getRecord(this.visitorId);is.visitorId);
    if (!record) return;
    if (!this.dialogueRuntime) { {
      const npcState = this.npc.getState(record.id);te(record.id);
      this.dialogueRuntime = {
        visitCount: npcState.visitCount,
        relationship: npcState.relationship,tate.relationship,
        trust: npcState.trust,trust: npcState.trust,
        suspicion: npcState.suspicion,   suspicion: npcState.suspicion,
        knownFacts: [...npcState.knownFacts],
        storyFlags: [...npcState.storyFlags],..npcState.storyFlags],
        usedQuestions: [],
      };
    }
    const node = this.dialogue.getNode(this.dialogueNodeId);this.dialogue.getNode(this.dialogueNodeId);
    if (!node) return;
    const choices = this.dialogue.getAvailableChoices(node.id, this.dialogueRuntime);
    const item = this.visit.purchaseItemId.visit.purchaseItemId
      ? this.shop.getItems().find((candidate) => candidate.id === this.visit.purchaseItemId)idate.id === this.visit.purchaseItemId)
      : undefined;
    const requestText = this.dialogueNodeId === 'greeting'this.dialogueNodeId === 'greeting'
      ? `Добрый вечер. Мне, пожалуйста, полный бак на колонке ${this.visit.pumpId}.${item ? ` Также нужен товар: ${item.name}.` : ''}`ечер. Мне, пожалуйста, полный бак на колонке ${this.visit.pumpId}.${item ? ` Также нужен товар: ${item.name}.` : ''}`
      : node.npcText;
    this.visitManager.startConversation(this.visit);his.visit);
    this.state.setActivity('Разговор с посетителем');ty('Разговор с посетителем');
    this.ui.dialogue = {alogue = {
      open: true,open: true,
      name: record.name,   name: record.name,
      text: requestText,      text: requestText,
      history: [...this.dialogueHistory],
      choices,
    };
  }

  private chooseDialogue(choice: DialogueChoice): void {void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record || !this.dialogueRuntime) return;;
    this.dialogue.applyChoice(choice, this.dialogueRuntime);me);
    this.visitManager.completeConversation(this.visit);
    const npcState = this.npc.getState(record.id);
    npcState.relationship = this.dialogueRuntime.relationship;onship;
    npcState.trust = this.dialogueRuntime.trust;
    npcState.suspicion = this.dialogueRuntime.suspicion;
    npcState.knownFacts = [...this.dialogueRuntime.knownFacts];ialogueRuntime.knownFacts];
    npcState.storyFlags = [...this.dialogueRuntime.storyFlags];[...this.dialogueRuntime.storyFlags];
    this.dialogueHistory.push(`Игрок: ${choice.text}`);(`Игрок: ${choice.text}`);
    if (choice.isEnding || choice.nextNodeId === 'documents') {e.isEnding || choice.nextNodeId === 'documents') {
      this.dialogueHistory.push('Посетитель передал документы для проверки.'); this.dialogueHistory.push('Посетитель передал документы для проверки.');
      this.ui.dialogue.open = false;= false;
      this.openComputer();
      this.renderDocuments();
      return;
    }
    if (choice.nextNodeId) {
      this.dialogueNodeId = choice.nextNodeId;his.dialogueNodeId = choice.nextNodeId;
      const nextNode = this.dialogue.getNode(choice.nextNodeId); const nextNode = this.dialogue.getNode(choice.nextNodeId);
      if (nextNode) {   if (nextNode) {
       
  private renderFuel(): void {
    const record = this.npc.getRecord(this.visitorId);s.visitorId);
    if (!record || !this.visit.progress.serviceAuthorized) return;!this.visit.progress.serviceAuthorized) return;
    const tankNeeded = Math.ceil(record.vehicle.tankCapacity - record.vehicle.fuelLevel);
    this.visitManager.startFueling(this.visit);g(this.visit);
    this.state.setActivity('Заправка автомобиля');
    this.setTitle('ЗАПРАВКА / КОЛОНКИ', {/ КОЛОНКИ', {
      page: 'fuel',
      message: `Запрос посетителя: колонка ${this.visit.pumpId} · Автомобиль: ${record.vehicle.make} ${record.vehicle.model} · Нужно: ${tankNeeded} л · ${record.vehicle.fuelType === 'diesel' ? 'Дизель' : 'Бензин'}`,ehicle.make} ${record.vehicle.model} · Нужно: ${tankNeeded} л · ${record.vehicle.fuelType === 'diesel' ? 'Дизель' : 'Бензин'}`,
      entryAction: 'select-pump',yAction: 'select-pump',
      entries: this.fuel.getPumps().map((pump) => ({ntries: this.fuel.getPumps().map((pump) => ({
        id: String(pump.id),     id: String(pump.id),
        title: `КОЛОНКА ${pump.id}`,        title: `КОЛОНКА ${pump.id}`,
        detail: `${pump.fuelType === 'diesel' ? 'Дизель' : 'Бензин'} · ${pump.stock} л`,' ? 'Дизель' : 'Бензин'} · ${pump.stock} л`,
      })),
    });
  }

  private selectPump(pumpId: number): void {
    const record = this.npc.getRecord(this.visitorId);.npc.getRecord(this.visitorId);
    if (!record) return;
    const tankNeeded = Math.ceil(record.vehicle.tankCapacity - record.vehicle.fuelLevel);e.fuelLevel);
    if (pumpId !== this.visit.pumpId) {umpId !== this.visit.pumpId) {
      this.setTitle('ЗАПРАВКА / НЕВЕРНАЯ КОЛОНКА', {tTitle('ЗАПРАВКА / НЕВЕРНАЯ КОЛОНКА', {
        page: 'result',   page: 'result',
        message: `Посетитель просил колонку ${this.visit.pumpId}. Текущая операция отменена.`,
        actions: [{ label: 'Выбрать колонку снова', action: 'retry-fuel' }], 'Выбрать колонку снова', action: 'retry-fuel' }],
      });
      return;
    }
    const result = this.fuel.dispense(pumpId, record.vehicle.fuelType, record.vehicle.tankCapacity, record.vehicle.fuelLevel, tankNeeded);lType, record.vehicle.tankCapacity, record.vehicle.fuelLevel, tankNeeded);
    if (!result.success) {result.success) {
      this.setTitle('ЗАПРАВКА / ОШИБКА', {tTitle('ЗАПРАВКА / ОШИБКА', {
        page: 'result',   page: 'result',
        message: `Причина: ${result.reason ?? 'ошибка'}.`,'ошибка'}.`,
        actions: [{ label: 'Повторить', action: 'retry-fuel' }],ction: 'retry-fuel' }],
      });
      return;
    }
    record.vehicle.fuelLevel += result.liters;
    this.economy.addRevenue(result.cost);    this.economy.addRevenue(result.cost);
    this.nightRevenue += result.cost;;
    this.state.shift.money = this.economy.record.balance;ord.balance;
    this.syncComputerBalance();lance();
    this.visitManager.finishFueling(this.visit);

    if (this.visit.purchaseItemId) {his.visit.purchaseItemId) {
      this.setTitle('ЗАПРАВКА / ЗАВЕРШЕНО', {etTitle('ЗАПРАВКА / ЗАВЕРШЕНО', {
        page: 'result',
        message: `Выдано ${result.liters} л. Сумма топлива: ${result.cost} ₽.`,оплива: ${result.cost} ₽.`,
        actions: [{ label: 'Оформить запрошенный товар', action: 'cash' }],ный товар', action: 'cash' }],
      });
    } else {
      this.visit.progress.paymentCompleted = true;
      this.visitManager.completePayment(this.visit);s.visitManager.completePayment(this.visit);
      this.setTitle('ЗАПРАВКА / ЗАВЕРШЕНО', { this.setTitle('ЗАПРАВКА / ЗАВЕРШЕНО', {
        page: 'result',     page: 'result',
        message: `Выдано ${result.liters} л. Оплата: ${result.cost} ₽.`,        message: `Выдано ${result.liters} л. Оплата: ${result.cost} ₽.`,
        actions: [{ label: 'Завершить обслуживание', action: 'complete' }],вершить обслуживание', action: 'complete' }],
      });
    }
  }

  private renderShop(): void {
    this.state.setActivity('Продажа товаров');tivity('Продажа товаров');
    this.setTitle('МАГАЗИН / НОВАЯ ПРОДАЖА', {Н / НОВАЯ ПРОДАЖА', {
      page: 'shop',
      entryAction: 'sell-item',
      entries: this.shop.getItems().map((item) => ({ies: this.shop.getItems().map((item) => ({
        id: item.id,
        title: item.name, title: item.name,
        detail: `${item.salePrice} ₽ · остаток ${item.stock}`,     detail: `${item.salePrice} ₽ · остаток ${item.stock}`,
        disabled: item.stock <= 0,        disabled: item.stock <= 0,
      })),
      actions: [{ label: 'Завершить визит', action: 'next' }],
    });
  }

  private sellItem(itemId: string): void {Id: string): void {
    const itemBefore = this.shop.getItems().find((item) => item.id === itemId);tem) => item.id === itemId);
    const result = this.shop.sell(itemId, 1);
    if (!result.success) {result.success) {
      this.setTitle('МАГАЗИН / НЕДОСТУПНО', {tTitle('МАГАЗИН / НЕДОСТУПНО', {
        page: 'result',   page: 'result',
        message: 'Товар закончился или не найден.', найден.',
        actions: [{ label: 'Назад к ассортименту', action: 'retry-shop' }],ссортименту', action: 'retry-shop' }],
      });
      return;
    }
    this.economy.addRevenue(result.cost);venue(result.cost);
    this.nightRevenue += result.cost; this.nightRevenue += result.cost;
    this.state.shift.money = this.economy.record.balance;    this.state.shift.money = this.economy.record.balance;
    this.syncComputerBalance();;
    this.journal.push(`Продан товар: ${itemBefore?.name ?? itemId}`);itemBefore?.name ?? itemId}`);
    this.renderShop();
  }

  private renderCash(): void {
    const report = this.economy.record;this.economy.record;
    const record = this.npc.getRecord(this.visitorId);d = this.npc.getRecord(this.visitorId);
    if (!record) return;
    const requested = this.shop.getItems().find((item) => item.id === this.visit.purchaseItemId);d);
    this.setTitle('КАССА / ПОКУПКА ПОСЕТИТЕЛЯ', {setTitle('КАССА / ПОКУПКА ПОСЕТИТЕЛЯ', {
      page: 'cash',cash',
      cards: [{
        title: 'ЗАПРОС ПОСЕТИТЕЛЯ',
        details: [`${requested?.name ?? 'Товар не указан'} · ${requested?.salePrice ?? 0} ₽`],uested?.salePrice ?? 0} ₽`],
      }],,
      rows: [
        { label: 'Посетитель', value: record.name },
        { label: 'Текущий баланс', value: `${report.balance} ₽` },
        { label: 'Остаток товара', value: requested?.stock ?? 0 },{ label: 'Остаток товара', value: requested?.stock ?? 0 },
      ],,
      actions: [   actions: [
        { label: 'Подтвердить продажу', action: 'sell', disabled: requested?.stock === 0 || !requested },        { label: 'Подтвердить продажу', action: 'sell', disabled: requested?.stock === 0 || !requested },
        { label: 'Завершить обслуживание', action: 'complete', disabled: !this.visit.progress.purchaseCompleted },ние', action: 'complete', disabled: !this.visit.progress.purchaseCompleted },
      ],
    });
  }

  private sellRequestedItem(): void {
    const requested = this.shop.getItems().find((item) => item.id === this.visit.purchaseItemId);Items().find((item) => item.id === this.visit.purchaseItemId);
    if (!requested || this.visit.progress.purchaseCompleted) return;ed) return;
    const sale = this.shop.sell(requested.id, 1);(requested.id, 1);
    if (!sale.success) return;
    this.economy.addRevenue(sale.cost);
    this.nightRevenue += sale.cost;
    this.state.shift.money = this.economy.record.balance;oney = this.economy.record.balance;
    this.syncComputerBalance(); this.syncComputerBalance();
    this.visitManager.completePurchase(this.visit);    this.visitManager.completePurchase(this.visit);
    this.visitManager.completePayment(this.visit);his.visit);
    this.journal.push(`Посетитель приобрёл товар: ${requested.name}`);uested.name}`);
    this.renderCash();
  }

  private completeActiveVisit(): void { completeActiveVisit(): void {
    if (!this.visitManager.completeVisit(this.visit)) {.visitManager.completeVisit(this.visit)) {
      this.setTitle('ВИЗИТ НЕ ЗАВЕРШЁН', { this.setTitle('ВИЗИТ НЕ ЗАВЕРШЁН', {
        page: 'result',        page: 'result',
        message: 'Есть обязательные действия: решение, заправка, товар или оплата.',р или оплата.',
      });
      return;
    } }

    if (this.visit.progress.serviceAuthorized) this.nightServed += 1;viceAuthorized) this.nightServed += 1;
    else this.nightRefused += 1;
    this.nextVisitor();r();
  }  }

  private nextVisitor(): void {
    this.npc.consumeFuelForTravel(this.visitorId);el(this.visitorId);
    this.seed += 1; += 1;

    if (this.nightVisitorQueue.length === 0) {    if (this.nightVisitorQueue.length === 0) {
      this.nightManager.requestEnd();
      this.renderNightReport();
      return;   return;
    }    }

    const nextId = this.nightVisitorQueue.shift();
    if (nextId) this.setupActiveVisitor(nextId);upActiveVisitor(nextId);
  }

  private renderVisitors(): void {
    const record = this.npc.getRecord(this.visitorId);.npc.getRecord(this.visitorId);
    if (!record) return;) return;
    const visitorState = this.npc.getState(record.id);is.npc.getState(record.id);
    this.state.setActivity('Обслуживание посетителя');Activity('Обслуживание посетителя');
    this.setTitle('ПОСЕТИТЕЛИ / АКТИВНЫЙ ВИЗИТ', {
      page: 'visitors',
      cards: [{s: [{
        title: record.name,itle: record.name,
        details: [ls: [
          `${record.age} лет · ${record.residence}`,
          `${record.vehicle.make} ${record.vehicle.model} · ${record.vehicle.plate}`,
        ],
      }],
      rows: [ws: [
        { label: 'Статус', value: 'Ожидает решения' }, 'Статус', value: 'Ожидает решения' },
        { label: 'Прибытие', value: `02:${String(8 + visitorState.visitCount).padStart(2, '0')}` },tate.visitCount).padStart(2, '0')}` },
        { label: 'Доверие', value: `${visitorState.trust}%` },%` },
        { label: 'Визитов', value: visitorState.visitCount },tCount },
      ],
      actions: [ctions: [
        { label: 'Осмотреть через окно', action: 'inspect' },     { label: 'Осмотреть через окно', action: 'inspect' },
        { label: 'Начать разговор', action: 'dialogue' },        { label: 'Начать разговор', action: 'dialogue' },
        { label: 'Документы', action: 'documents' },n: 'documents' },
      ],
    });
  }

  private renderMessenger(): void {
    this.setTitle('СООБЩЕНИЯ / НАЧАЛЬСТВО', {
      page: 'messenger',: 'messenger',
      cards: [ds: [
        {
          title: '02:14 · Начальство',
          details: ['Сверяйте номер автомобиля с документами. При несоответствии не приступайте к обслуживанию.'],details: ['Сверяйте номер автомобиля с документами. При несоответствии не приступайте к обслуживанию.'],
        },},
        {
          title: '02:21 · Диспетчер',   title: '02:21 · Диспетчер',
          details: ['Сообщение может ожидать подтверждения. Не передавайте сведения о посетителях другим лицам.'],       details: ['Сообщение может ожидать подтверждения. Не передавайте сведения о посетителях другим лицам.'],
        },        },
      ],
      actions: [{ label: 'Подтвердить инструкции', action: 'confirm' }],
    });
  }

  private initializeNight(night: number): void {
    const definition = night === 1 ? this.nightManager.getNight() : this.nightManager.createNight(night);    const definition = night === 1 ? this.nightManager.getNight() : this.nightManager.createNight(night);
    this.state.shift.night = definition.night;inition.night;
    this.state.shift.shiftMinutes = definition.startMinutes;utes = definition.startMinutes;
    const rules = this.ruleManager.generate(definition.night, this.seed);Manager.generate(definition.night, this.seed);
    this.ui.notices = rules.map((rule) => ({ title: rule.title, text: rule.description }));es.map((rule) => ({ title: rule.title, text: rule.description }));

    this.nightVisitorQueue = []; = [];
    this.impostorIds.clear();ar();
    this.nightVisitors = 0;
    this.nightServed = 0;
    this.nightRefused = 0;
    this.nightCorrect = 0;
    this.nightWrong = 0;
    this.nightImpostorsCaught = 0;    this.nightImpostorsCaught = 0;
    this.nightImpostorsMissed = 0;
    this.nightInnocentWronglyRefused = 0;
    this.nightRevenue = 0;
    this.nightExpenses = 0;

    const records = this.npc.getRecords();
    for (let index = 0; index < definition.visitorTarget; index += 1) {    for (let index = 0; index < definition.visitorTarget; index += 1) {
      const record = records[Math.abs(this.seed + definition.night * 7 + index * 3) % records.length];;
      if (record) this.nightVisitorQueue.push(record.id);
    }
    if (this.nightVisitorQueue.length === 0 && records[0]) this.nightVisitorQueue.push(records[0].id);    if (this.nightVisitorQueue.length === 0 && records[0]) this.nightVisitorQueue.push(records[0].id);

    const impostorIndex = Math.abs(this.seed + definition.night * 5) % this.nightVisitorQueue.length;itorQueue.length;
    const impostorId = this.nightVisitorQueue[impostorIndex]; const impostorId = this.nightVisitorQueue[impostorIndex];
    if (impostorId) this.impostorIds.add(impostorId);    if (impostorId) this.impostorIds.add(impostorId);

    this.nightVisitors = this.nightVisitorQueue.length;
    this.setupActiveVisitor(this.nightVisitorQueue.shift() ?? records[0]?.id ?? '');tor(this.nightVisitorQueue.shift() ?? records[0]?.id ?? '');
  }  }

  private setupActiveVisitor(id: string): void {: string): void {
    const record = id ? this.npc.getRecord(id) : undefined;ecord(id) : undefined;
    if (!record) return;

    this.visitorId = record.id;    this.visitorId = record.id;
    this.visitResolved = false;
    this.dialogueNodeId = 'greeting';
    this.dialogueRuntime = null;ogueRuntime = null;
    this.dialogueHistory.splice(0, this.dialogueHistory.length);

    this.impostorProfile = this.impostorIds.has(record.id)
      ? this.impostorGenerator.generate(record, this.seed, this.nightManager.getNightNumber())))
      : null;
    this.documentSet = this.documentGenerator.generate(record, this.nightManager.getNightNumber(), this.impostorProfile ?? undefined);.nightManager.getNightNumber(), this.impostorProfile ?? undefined);

    const pumpId = this.fuel.selectPumpForFuelType(record.vehicle.fuelType, this.seed + record.name.length).id;    const pumpId = this.fuel.selectPumpForFuelType(record.vehicle.fuelType, this.seed + record.name.length).id;
    this.visit = this.visitManager.create(record.id, pumpId, record.preferences[0] ?? null);eate(record.id, pumpId, record.preferences[0] ?? null);
    this.visitManager.receiveRequest(this.visit);est(this.visit);
    this.state.setActivity('Посетитель у окна — ожидает внимания');ожидает внимания');
  }

  private renderNightReport(): void {id {
    const report: NightReport = {
      night: this.nightManager.getNightNumber(),tNumber(),
      visitors: this.nightVisitors,
      served: this.nightServed,
      refused: this.nightRefused,
      correctDecisions: this.nightCorrect,
      wrongDecisions: this.nightWrong,rong,
      impostorsPresent: this.impostorIds.size,orIds.size,
      impostorsCaught: this.nightImpostorsCaught,
      impostorsMissed: this.nightImpostorsMissed,
      innocentWronglyRefused: this.nightInnocentWronglyRefused,innocentWronglyRefused: this.nightInnocentWronglyRefused,
      revenue: this.nightRevenue,
      expenses:
      profit: this.nightRevenue - this.nightExpenses,enue - this.nightExpenses,
      unusualEvents: this.nightManager.getNight().unusualEvents,Events: this.nightManager.getNight().unusualEvents,
    };
    this.nightManager.setReport(report);
    this.setTitle(`ОТЧЁТ ПО СМЕНЕ · НОЧЬ ${report.night}`, {ght`, {
      page: 'night-report',
      rows: [
        { label: 'Посетителей', value: report.visitors },
        { label: 'Обслужено', value: report.served },
        { label: 'Отказов', value: report.refused },
        { label: 'Верных решений', value: report.correctDecisions },sions },
        { label: 'Ошибочных решений', value: report.wrongDecisions },ecisions },
        { label: 'Самозванцев обнаружено', value: report.impostorsCaught },{ label: 'Самозванцев обнаружено', value: report.impostorsCaught },
        { label: 'Самозванцев пропущено', value: report.impostorsMissed },
        { label: 'Доход', value: `${report.revenue} ₽` }, { label: 'Доход', value: `${report.revenue} ₽` },
        { label: 'Расходы', value: `${report.expenses} ₽` },     { label: 'Расходы', value: `${report.expenses} ₽` },
        { label: 'Прибыль', value: `${report.profit} ₽` },        { label: 'Прибыль', value: `${report.profit} ₽` },
      ],
      actions: [{ label: 'Начать следующую ночь', action: 'next-night
    });
  }

  private startNextNight(): void {d {
    const next = this.nightManager.startNextNight();r.startNextNight();
    this.initializeNight(next.night);zeNight(next.night);
  }

  async save(): Promise<void> {
    await this.saves.createSave({
      version: 1,
      seed: this.seed,
      night: this.state.shift.night,
      shiftMinutes: this.state.shift.shiftMinutes,,
      money: this.economy.record.balance,
      npcStates: this.npc.exportStates(),tates(),
      activeVisit: this.visit,this.visit,
      dialogueNodeId: this.dialogueNodeId,d,
      dialogueHistory: [...this.dialogueHistory],ialogueHistory: [...this.dialogueHistory],
      storyFlags: this.journal.filter((entry) => entry.includes('ошиб')),   storyFlags: this.journal.filter((entry) => entry.includes('ошиб')),
      journal: [...this.journal],      journal: [...this.journal],
      settings: {},
      savedAt: new Date().toISOString(),
    });
  }

  async load(): Promise<boolean> {
    const save = await this.saves.loadSave();ve();
    if (!save) return false;
    this.seed = save.seed;
    this.state.shift.night = save.night;
    this.state.shift.shiftMinutes = save.shiftMinutes;
    this.state.shift.money = save.money;
    this.economy.record.balance = save.money;
    this.syncComputerBalance();
    this.npc.restoreStates(save.npcStates as never[]);e.npcStates as never[]);
    if (save.activeVisit && typeof save.activeVisit === 'object') {(save.activeVisit && typeof save.activeVisit === 'object') {
      const restored = save.activeVisit as Visit; const restored = save.activeVisit as Visit;
      if (this.npc.getRecord(restored.npcId)) {
        this.visitorId = restored.npcId;
        this.visit = restored;
      } }
    }
    if (typeof save.dialogueNodeId === 'string') this.dialogueNodeId = save.dialogueNodeId; if (typeof save.dialogueNodeId === 'string') this.dialogueNodeId = save.dialogueNodeId;
    if (Array.isArray(save.dialogueHistory)) {    if (Array.isArray(save.dialogueHistory)) {
      this.dialogueHistory.splice(0, this.dialogueHistory.length, ...(save.dialogueHistory as string[]));y.splice(0, this.dialogueHistory.length, ...(save.dialogueHistory as string[]));
    }
    return true; return true;
  }  }

  startDialogue(): void {
    this.renderDialogue();
  }

  closeComputer(): void {{
    this.ui.computerOpen = false;;
    this.ui.computerFocused = false;;
  }

  openComputer(): void { openComputer(): void {
    this.ui.computerOpen = true;    this.ui.computerOpen = true;
