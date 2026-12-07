import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/EventBus';
import { Game } from '../../src/core/Game';
import { GameState } from '../../src/core/GameState';
import { FIX_NIGHT_COST, START_VALUE } from '../../src/systems/score/ScoreRules';
<<<<<<< HEAD
=======
import { NPCManager } from '../../src/systems/npc/NPCManager';
>>>>>>> develop
import { createGameUIState } from '../../src/ui/MenuState';

function completeCashStepsWithoutDialogue(ui: ReturnType<typeof createGameUIState>): void {
  approveNextOrdinaryVisitor(ui);
  ui.onAction('cash');

  const item = ui.menu?.entries?.[0];
  if (item) ui.onAction('cash-select-item', item.id);
  ui.onAction('cash-fuel');
  ui.onAction('cash-sell');
}

function approveNextOrdinaryVisitor(ui: ReturnType<typeof createGameUIState>): void {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    ui.onAction('open-panel', 'database');
    ui.onAction('documents');
    ui.onAction('approve');
    if (ui.menu?.actions?.some((action) => action.action === 'fuel')) return;
  }
  throw new Error('No ordinary visitor was available for the test');
}

describe('Game visitor workflow', () => {
  it('shows database details, visitor answers, and documents together', () => {
    const ui = createGameUIState();
    const game = new Game(new GameState(), new EventBus(), ui);

    game.startDialogue();
    const askDestination = ui.dialogue.choices.find((choice) => choice.nextNodeId === 'destination');
    expect(askDestination).toBeDefined();
    if (!askDestination) return;
    ui.onDialogueChoice(askDestination);

    const requestDocuments = ui.dialogue.choices.find((choice) => choice.nextNodeId === 'documents');
    expect(requestDocuments).toBeDefined();
    if (!requestDocuments) return;
    ui.onDialogueChoice(requestDocuments);

    expect(ui.menu?.page).toBe('documents');
    expect(ui.menu?.cards?.map((card) => card.title)).toEqual(['ДАННЫЕ БАЗЫ', 'ОТВЕТЫ ПОСЕТИТЕЛЯ']);
    expect(ui.menu?.cards?.[1]?.details.some((detail) => detail.startsWith('Посетитель: '))).toBe(true);
    expect(ui.menu?.documents?.length).toBeGreaterThan(0);
  });

  it('confirms fueling before item sale and reports the sold item', () => {
    const ui = createGameUIState();
    const game = new Game(new GameState(), new EventBus(), ui);
    game.startDialogue();

    const requestDocuments = ui.dialogue.choices.find((choice) => choice.nextNodeId === 'documents');
    expect(requestDocuments).toBeDefined();
    if (!requestDocuments) return;
    ui.onDialogueChoice(requestDocuments);
    approveNextOrdinaryVisitor(ui);
    ui.onAction('cash');

    const firstItem = ui.menu?.entries?.[0];
    if (firstItem) ui.onAction('cash-select-item', firstItem.id);
    ui.onAction('cash-fuel');

    expect(ui.menu?.page).toBe('cash');
    expect(ui.menu?.cards?.[0]?.title).toContain('ЗАПРАВКА ЗАВЕРШЕНА');
    expect(ui.menu?.actions?.some((action) => action.action === 'cash-fuel')).toBe(false);
    expect(ui.menu?.actions?.find((action) => action.action === 'cash-sell')?.disabled).toBe(false);

    ui.onAction('cash-sell');

    expect(ui.menu?.cards?.[1]?.details.some((detail) => detail.startsWith('Продано:'))).toBe(true);
    expect(ui.menu?.actions?.find((action) => action.action === 'complete')?.disabled).toBe(false);
  });

  it('allows completion when documents were checked without dialogue choices', () => {
    const ui = createGameUIState();
    const state = new GameState();
    new Game(state, new EventBus(), ui);
    completeCashStepsWithoutDialogue(ui);

    expect(ui.menu?.actions?.find((action) => action.action === 'complete')?.disabled).toBe(false);
    ui.onAction('complete');
    expect(ui.menu).toBeNull();
    expect(state.shift.activeActivity).toBe('Посетитель у окна — ожидает внимания');
  });

  it('finishes the active visit before showing the night report and counts actual visitors', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      const ui = createGameUIState();
      const state = new GameState();
      const game = new Game(state, new EventBus(), ui);
      game.startVisitTimer();
      game.update(3.9);
      completeCashStepsWithoutDialogue(ui);

      state.advanceTime(1400);
      game.update(0);
      expect(ui.menu?.page).toBe('cash');

      const scoreBeforeCompletion = ui.hud.score;
      ui.onAction('complete');
      expect(ui.menu?.page).toBe('night-report');
      expect(ui.menu?.rows?.find((row) => row.label === 'Клиентов принято')?.value).toBe(1);
      expect(ui.menu?.rows?.find((row) => row.label === 'Обслужено')?.value).toBe(1);
      expect(ui.menu?.rows?.find((row) => row.label === 'Очки за ночь')?.value).toBe(ui.hud.score);
      expect(ui.hud.score).toBeGreaterThan(0);
      expect(ui.hud.score - scoreBeforeCompletion).toBe(START_VALUE - 3 * 2 + FIX_NIGHT_COST);
    } finally {
      random.mockRestore();
    }
  });

  it('waits until 06:00 to award the night bonus after all visitors leave', () => {
    const ui = createGameUIState();
    const state = new GameState();
    const game = new Game(state, new EventBus(), ui);
<<<<<<< HEAD
    game.startVisitTimer();
    game.update(3.9);
    completeCashStepsWithoutDialogue(ui);
=======

    for (let visitor = 0; visitor < 3; visitor += 1) {
      ui.onAction('open-panel', 'database');
      ui.onAction('documents');
      ui.onAction('refuse');
    }

    expect(ui.menu).toBeNull();
    expect(state.shift.shiftMinutes).toBe(22 * 60);
>>>>>>> develop

    state.advanceTime(1400);
    game.update(0);

<<<<<<< HEAD
    const scoreBeforeCompletion = ui.hud.score;
    ui.onAction('complete');
    expect(ui.menu?.page).toBe('night-report');
    expect(ui.menu?.rows?.find((row) => row.label === 'Клиентов принято')?.value).toBe(1);
    expect(ui.menu?.rows?.find((row) => row.label === 'Обслужено')?.value).toBe(1);
    expect(ui.menu?.rows?.find((row) => row.label === 'Очки за ночь')?.value).toBe(ui.hud.score);
    expect(ui.hud.score).toBeGreaterThan(0);
    expect(ui.hud.score - scoreBeforeCompletion).toBe(START_VALUE - 3 * 2 + FIX_NIGHT_COST);
  });

  it('waits until 06:00 to award the night bonus after all visitors leave', () => {
    const ui = createGameUIState();
    const state = new GameState();
    const game = new Game(state, new EventBus(), ui);

    for (let visitor = 0; visitor < 3; visitor += 1) {
      ui.onAction('open-panel', 'database');
      ui.onAction('documents');
      ui.onAction('refuse');
    }

    expect(ui.menu).toBeNull();
    expect(state.shift.shiftMinutes).toBe(22 * 60);

    state.advanceTime(1400);
    game.update(0);

    expect(ui.menu?.page).toBe('night-report');
=======
    expect(ui.menu?.page).toBe('night-report');
>>>>>>> develop
    expect(ui.menu?.rows?.find((row) => row.label === 'Очки за ночь')?.value).toBe(ui.hud.score);
  });

  it('adds new visitors while the night is active, including after the queue is empty', () => {
    const ui = createGameUIState();
    const state = new GameState();
    const game = new Game(state, new EventBus(), ui);

    for (let visitor = 0; visitor < 3; visitor += 1) {
      ui.onAction('open-panel', 'database');
      ui.onAction('documents');
      ui.onAction('refuse');
    }

    expect(state.shift.activeActivity).toBe('Ожидание окончания смены в 06:00');
    game.update(11.99);
    expect(state.shift.activeActivity).toBe('Ожидание окончания смены в 06:00');
    game.update(13.01);
    expect(state.shift.activeActivity).toBe('Посетитель у окна — ожидает внимания');
  });

  it('does not spawn another visitor after 06:00', () => {
    const ui = createGameUIState();
    const state = new GameState();
    const game = new Game(state, new EventBus(), ui);

    for (let visitor = 0; visitor < 3; visitor += 1) {
      ui.onAction('open-panel', 'database');
      ui.onAction('documents');
      ui.onAction('refuse');
    }

    state.advanceTime(1400);
    game.update(25);

    expect(ui.menu?.page).toBe('night-report');
    expect(state.shift.shiftMinutes).toBe(30 * 60);
  });

  it('immediately closes a refused visit and signals the next arrival', () => {
    const ui = createGameUIState();
    const events = new EventBus();
    new Game(new GameState(), events, ui);

    let nextVisitor = false;
    events.on<{ nextVisitor: boolean }>('visitor.departed', ({ nextVisitor: hasNextVisitor }) => {
      nextVisitor = hasNextVisitor;
    });

    ui.onAction('open-panel', 'database');
    ui.onAction('documents');
    ui.onAction('refuse');

    expect(ui.menu).toBeNull();
    expect(ui.computerOpen).toBe(false);
    expect(ui.dialogue.open).toBe(false);
    expect(nextVisitor).toBe(true);
  });
<<<<<<< HEAD

=======
>>>>>>> develop
  it('starts each night with two bullets and prevents shooting after they are used', () => {
    const ui = createGameUIState();
    const game = new Game(new GameState(), new EventBus(), ui);

    expect(ui.hud.ammo).toBe(2);
    for (let shot = 0; shot < 2; shot += 1) {
      ui.onAction('open-panel', 'database');
      ui.onAction('documents');
      expect(ui.menu?.actions?.find((action) => action.action === 'shoot')?.disabled).toBe(false);
      ui.onAction('shoot');
    }

    expect(ui.hud.ammo).toBe(0);
    ui.onAction('open-panel', 'database');
    ui.onAction('documents');
    expect(ui.menu?.actions?.find((action) => action.action === 'shoot')?.disabled).toBe(true);
    ui.onAction('shoot');
    expect(ui.hud.ammo).toBe(0);

    ui.onAction('next-night');
    expect(ui.hud.ammo).toBe(2);
    game.update(0);
  });

  it('shows both refusal and shooting actions on the document screen', () => {
    const ui = createGameUIState();
    new Game(new GameState(), new EventBus(), ui);

    ui.onAction('open-panel', 'database');
    ui.onAction('documents');

    expect(ui.menu?.actions?.some((action) => action.action === 'refuse' && action.label === 'Отказать')).toBe(true);
    expect(ui.menu?.actions?.some((action) => action.action === 'shoot')).toBe(true);
  });

  it('awards bonus points for shooting a maniac', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.077);
    try {
      const ui = createGameUIState();
      const events = new EventBus();
      new Game(new GameState(), events, ui);

      ui.onAction('open-panel', 'database');
      ui.onAction('documents');
      ui.onAction('shoot');

      expect(ui.hud.score).toBe(250);
      expect(ui.hud.ammo).toBe(1);
    } finally {
      random.mockRestore();
    }
  });

  it('penalizes shooting a strange visitor', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.0556);
    try {
      const ui = createGameUIState();
      const events = new EventBus();
      new Game(new GameState(), events, ui);

      ui.onAction('open-panel', 'database');
      ui.onAction('documents');
      ui.onAction('shoot');

      expect(ui.hud.score).toBe(-150);
      expect(ui.hud.ammo).toBe(1);
    } finally {
      random.mockRestore();
    }
  });

  it('penalizes allowing a maniac to fuel', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.077);
    try {
      const ui = createGameUIState();
      const events = new EventBus();
      new Game(new GameState(), events, ui);

      ui.onAction('open-panel', 'database');
      ui.onAction('documents');
      ui.onAction('approve');

      expect(ui.hud.score).toBe(-200);
      expect(ui.hud.ammo).toBe(2);
    } finally {
      random.mockRestore();
    }
  });

  it('uses the special greeting and answers for a maniac', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.077);
    try {
      const ui = createGameUIState();
      new Game(new GameState(), new EventBus(), ui);

      ui.onAction('dialogue');
<<<<<<< HEAD
      expect(ui.dialogue.text).toContain('Не стой у окна');
      ui.onAction('ask-visitor', 'name');
      expect(ui.menu?.cards?.[0]?.details.some((detail) => detail.includes('В документах написано.'))).toBe(true);
=======
      const killer = new NPCManager().getRecords().find((record) => record.name === ui.dialogue.name);
      expect(killer?.visitorType).toBe('killer');
      if (!killer) throw new Error('The test visitor should be a killer');
      expect(ui.dialogue.text).toContain(killer.openingLine);
      ui.onAction('ask-visitor', 'name');
      expect(ui.menu?.cards?.[0]?.details.some((detail) => detail.includes(killer.answers?.name ?? killer.name))).toBe(true);
    } finally {
      random.mockRestore();
    }
  });

  it('uses varied destination answers in both questions and dialogue', () => {
    const ui = createGameUIState();
    new Game(new GameState(), new EventBus(), ui);
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);

    try {
      ui.onAction('ask-visitor', 'destination');
      const answerLine = ui.menu?.cards?.[0]?.details.find((detail) => detail.startsWith('Ответ: '));
      expect(answerLine).toBeDefined();
      const firstAnswer = answerLine?.replace('Ответ: ', '');

      ui.onAction('dialogue');
      const destinationChoice = ui.dialogue.choices.find((choice) => choice.nextNodeId === 'destination');
      expect(destinationChoice).toBeDefined();
      if (destinationChoice) ui.onDialogueChoice(destinationChoice);
      expect(ui.dialogue.text).toBe(firstAnswer);

      random.mockReturnValue(0.1);
      const secondUi = createGameUIState();
      new Game(new GameState(), new EventBus(), secondUi);
      secondUi.onAction('ask-visitor', 'destination');
      const secondAnswerLine = secondUi.menu?.cards?.[0]?.details.find((detail) => detail.startsWith('Ответ: '));

      expect(secondAnswerLine?.replace('Ответ: ', '')).not.toBe(firstAnswer);
>>>>>>> develop
    } finally {
      random.mockRestore();
    }
  });
});
