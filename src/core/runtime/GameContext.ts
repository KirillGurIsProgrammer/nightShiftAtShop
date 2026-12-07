import type { EventBus } from '../EventBus';
import type { GameState } from '../GameState';
import type { IdentityDocument } from '../../entities/Document';
import type { FuelPumpState } from '../../entities/FuelPump';
import itemData from '../../data/items/items.json';
import type { ShopItem } from '../../entities/Item';
import { NPCManager } from '../../systems/npc/NPCManager';
import { DialogueManager, type DialogueChoice, type DialogueRuntimeState } from '../../systems/dialogue/DialogueManager';
import { InspectionManager } from '../../systems/inspection/InspectionManager';
import { FuelManager } from '../../systems/fuel/FuelManager';
import { ShopManager } from '../../systems/shop/ShopManager';
import { EconomyManager } from '../../systems/economy/EconomyManager';
import { EventDirector } from '../../systems/events/EventDirector';
import { HorrorDirector } from '../../systems/events/HorrorDirector';
import { SaveManager } from '../../persistence/SaveManager';
import { VisitManager, type Visit } from '../../systems/npc/VisitManager';
import type { GameUIState, MenuContent } from '../../ui/MenuState';
import { NightManager } from '../../systems/night/NightManager';
import { RuleManager } from '../../systems/night/RuleManager';
import { DocumentGenerator, type ImpostorProfile } from '../../systems/inspection/DocumentGenerator';
import { ImpostorGenerator } from '../../systems/inspection/ImpostorGenerator';
import type { DocumentSet } from '../../entities/Document';

import type { AccountClient } from '../../api/AccountClient';
import { BULLETS_PER_NIGHT } from '../../systems/score/WeaponRules';

export abstract class GameContext {

  protected readonly npc = new NPCManager();

  protected readonly dialogue = new DialogueManager();

  protected readonly inspection = new InspectionManager();

  protected readonly fuel: FuelManager;

  protected readonly shop: ShopManager;

  protected readonly economy = new EconomyManager();

  protected readonly eventDirector = new EventDirector();
  protected readonly horrorDirector: HorrorDirector;

  protected readonly saves = new SaveManager();

  protected readonly visitManager = new VisitManager();

  protected readonly nightManager = new NightManager();

  protected readonly ruleManager = new RuleManager();

  protected readonly documentGenerator = new DocumentGenerator();

  protected readonly impostorGenerator = new ImpostorGenerator();

  protected visitorId = '';

  protected totalScore = 0;

  protected visitElapsedSeconds = 0;

  protected visitTimerRunning = false;

  protected visitCompleted = true;

  protected nightCompleted = false;

  protected visit!: Visit;

  protected documentSet: DocumentSet | null = null;

  protected impostorProfile: ImpostorProfile | null = null;

  protected seed = 1701;

  protected visitResolved = false;

  protected bulletsRemaining = BULLETS_PER_NIGHT;

  protected dialogueNodeId = 'greeting';

  protected dialogueRuntime: DialogueRuntimeState | null = null;

  protected readonly dialogueHistory: string[] = [];

  protected readonly journal: string[] = [];

  protected nightQueue: string[] = [];

  protected readonly impostorIds = new Set<string>();

  protected nightStats = {
    visitors: 0,
    served: 0,
    refused: 0,
    correct: 0,
    wrong: 0,
    caught: 0,
    missed: 0,
    innocentRefused: 0,
    revenue: 0,
    expenses: 0,
    score: 0,
    shots: 0,
    killersCaught: 0,
    killersMissed: 0,
    innocentShots: 0,
    killersAppeared: 0,
  };

  protected totalCorrectDecisions = 0;

  protected nightsSurvived = 0;

  protected nextNightStarted = false;

  protected cashLiters = 10;

  protected cashItemId: string | null = null;

  protected cashFuelLiters = 0;

  protected cashFuelCost = 0;

  protected cashSaleMessage: string | null = null;

  protected constructor(
    protected readonly state: GameState,
    protected readonly events: EventBus,
    protected readonly ui: GameUIState,
    protected readonly account: AccountClient | null = null,
  ) {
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
    this.horrorDirector = new HorrorDirector(events);
    this.ui.hud.score = this.totalScore;
    this.ui.hud.ammo = this.bulletsRemaining;
  }

  protected addScore(points: number): void {
    this.totalScore += points;
    this.ui.hud.score = this.totalScore;
  }

  public abstract update(deltaSeconds: number): void;
  protected abstract initializeNight(night: number): void;
  protected abstract setupVisitor(id: string): void;
  protected abstract handleAction(action: string, payload?: string | number): void;
  protected abstract syncBalance(): void;
  protected abstract openPanel(name: string): void;
  protected abstract setTitle(title: string, content: Omit<MenuContent, 'title'>): void;
  protected abstract renderComputer(): void;
  protected abstract selectCashItem(itemId: string): void;
  protected abstract setCashLiters(liters: number): void;
  protected abstract getDocuments(): IdentityDocument[];
  protected abstract renderDocuments(): void;
  protected abstract resolveVisit(decision: 'approve' | 'refuse'): void;
  protected abstract renderDialogue(): void;
  protected abstract chooseDialogue(choice: DialogueChoice): void;
  protected abstract renderFuel(): void;
  protected abstract selectPump(pumpId: number): void;
  protected abstract renderShop(): void;
  protected abstract sellItem(itemId: string): void;
  protected abstract renderCash(): void;
  protected abstract sellRequestedItem(): void;
  protected abstract performCashFuel(): void;
  protected abstract sellSelectedItem(): void;
  protected abstract completeVisit(): void;
  protected abstract nextVisitor(): void;
  protected abstract finishNightIfReady(): void;
  protected abstract renderVisitors(): void;
  protected abstract renderMessenger(): void;
  protected abstract renderNightReport(): void;
  protected abstract startNextNight(): void;
  protected abstract save(): Promise<void>;
  protected abstract load(): Promise<boolean>;
  protected abstract askVisitor(question: string): void;
  public abstract startDialogue(): void;
  public abstract closeComputer(): void;
  public abstract openComputer(): void;
}
