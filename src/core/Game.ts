import { GameNightWorkflow } from './runtime/GameNightWorkflow';
import type { EventBus } from './EventBus';
import type { GameState } from './GameState';
import type { GameUIState } from '../ui/MenuState';
import type { HorrorFocusTarget } from '../systems/events/HorrorDirector';
import type { AccountClient } from '../api/AccountClient';

export class Game extends GameNightWorkflow {
  constructor(state: GameState, events: EventBus, ui: GameUIState, account?: AccountClient) {
    super(state, events, ui, account);
    this.ui.onAction = (action, payload) => this.handleAction(action, payload);
    this.ui.onDialogueChoice = (choice) => this.chooseDialogue(choice);
    this.initializeNight(state.shift.night);
    this.syncBalance();

    events.on<{ panel: string }>('ui.open', ({ panel }) => this.openPanel(panel));
    events.on<{ app: string }>('computer.app', ({ app }) => this.openPanel(app));
  }

  startDialogue(): void {
    this.renderDialogue();
  }

  closeComputer(): void {
    this.ui.computerOpen = false;
    this.ui.computerFocused = false;
  }

  openComputer(): void {
    this.ui.computerOpen = true;
    this.ui.computerFocused = true;
    this.ui.menu = { page: 'desktop', title: 'Рабочий стол' };
  }

  update(deltaSeconds: number): void {
    if (this.nightCompleted) return;

    if (this.visitTimerRunning && !this.visitCompleted) {
      this.visitElapsedSeconds += deltaSeconds;
    }

    this.horrorDirector.update(deltaSeconds);
    const expired = this.eventDirector.update(deltaSeconds);
    expired.forEach((id) => this.journal.push(`Событие завершено: ${id}`));
    if (Math.random() < deltaSeconds * 0.008) {
      const event = this.eventDirector.attempt(Math.random(), 0.3);
      if (event) {
        this.journal.push(`Необычное событие: ${event.name}`);
        this.events.emit('game.event', { event });
      }
    }
    if (this.nightManager.shouldEndByTime(this.state.shift.shiftMinutes) && !this.nightManager.isEndRequested()) {
      this.nightManager.requestEnd();
      this.state.setActivity('Смена закончилась — завершите текущий визит');
    }
    this.updateVisitorQueue(deltaSeconds);
    if (this.nightManager.isEndRequested()) this.finishNightIfReady();
  }

  setFocusTarget(target: HorrorFocusTarget): void {
    this.horrorDirector.setFocusTarget(target);
  }
}
