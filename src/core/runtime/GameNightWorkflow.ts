import { GameComputerWorkflow } from './GameComputerWorkflow';
import { type Visit } from '../../systems/npc/VisitManager';
import { FIX_NIGHT_COST } from '../../systems/score/ScoreRules';
import { BULLETS_PER_NIGHT } from '../../systems/score/WeaponRules';

export abstract class GameNightWorkflow extends GameComputerWorkflow {

  protected renderNightReport(): void {
    this.nightsSurvived = Math.max(this.nightsSurvived, this.nightManager.getNightNumber());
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
      score: this.nightStats.score,
      totalScore: this.totalScore,
    };
    this.setTitle(`ОТЧЁТ ПО СМЕНЕ · НОЧЬ ${report.night}`, {
      page: 'night-report',
      rows: [
        { label: 'Клиентов принято', value: report.visitors },
        { label: 'Обслужено', value: report.served },
        { label: 'Отказов', value: report.refused },
        { label: 'Верных решений', value: report.correctDecisions },
        { label: 'Ошибочных решений', value: report.wrongDecisions },
        { label: 'Самозванцев обнаружено', value: report.impostorsCaught },
        { label: 'Самозванцев пропущено', value: report.impostorsMissed },
        { label: 'Выстрелов', value: this.nightStats.shots },
        { label: 'Маньяков остановлено', value: this.nightStats.killersCaught },
        { label: 'Маньяков пропущено', value: this.nightStats.killersMissed },
        { label: 'Ошибочных выстрелов', value: this.nightStats.innocentShots },
        { label: 'Патронов осталось', value: `${this.bulletsRemaining}/${BULLETS_PER_NIGHT}` },
        { label: 'Прибыль', value: `${report.profit} ₽` },
        { label: 'Очки за ночь', value: report.score },
        { label: 'Всего очков', value: report.totalScore },
      ],
      actions: [{ label: 'Начать следующую ночь', action: 'next-night' }],
    });
    void this.submitLeaderboardScore();
  }

  protected finishNightIfReady(): void {
    if (this.nightCompleted || !this.visitCompleted || this.nightQueue.length > 0) return;
    this.nightCompleted = true;
    const NIGHT_COUNT = this.nightManager.getNightNumber();
    const nightPoints = FIX_NIGHT_COST * NIGHT_COUNT;
    this.addScore(nightPoints);
    this.nightStats.score += nightPoints;
    this.renderNightReport();
  }

  protected startNextNight(): void {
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
      version: 4,
      seed: this.seed,
      night: this.state.shift.night,
      shiftMinutes: this.state.shift.shiftMinutes,
      money: this.economy.record.balance,
      //totalRevenue: this.economy.record.revenue,
      //nightsSurvived: this.nightsSurvived,
      //totalCorrectDecisions: this.totalCorrectDecisions,
      totalScore: this.totalScore,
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
      ammoRemaining: this.bulletsRemaining,
      nightStats: { ...this.nightStats },
      savedAt: new Date().toISOString(),
    });
  }

  async load(): Promise<boolean> {
    const save = await this.saves.loadSave();
    if (!save) return false;
    this.seed = save.seed;
    this.nightManager.restoreNight(save.night);
    this.state.shift.night = save.night;
    this.state.shift.shiftMinutes = save.shiftMinutes;
    this.state.shift.money = save.money;
    this.totalScore = Number(save.totalScore ?? 0);
    this.ui.hud.score = this.totalScore;
    this.bulletsRemaining = Number.isFinite(save.ammoRemaining)
      ? Math.max(0, Math.min(BULLETS_PER_NIGHT, Number(save.ammoRemaining)))
      : BULLETS_PER_NIGHT;
    this.ui.hud.ammo = this.bulletsRemaining;
    this.economy.record.balance = save.money;
    //this.economy.record.revenue = save.totalRevenue ?? 0;
    //this.nightsSurvived = save.nightsSurvived ?? Math.max(0, save.night - 1);
    //this.totalCorrectDecisions = save.totalCorrectDecisions ?? Number(save.nightStats?.correct ?? 0);
    this.totalScore = Number(save.totalScore ?? 0);
    this.ui.hud.score = this.totalScore;
    this.bulletsRemaining = Number.isFinite(save.ammoRemaining)
      ? Math.max(0, Math.min(BULLETS_PER_NIGHT, Number(save.ammoRemaining)))
      : BULLETS_PER_NIGHT;
    this.ui.hud.ammo = this.bulletsRemaining;
    this.syncBalance();
    this.npc.restoreStates(save.npcStates as never[]);

    if (save.activeVisit && typeof save.activeVisit === 'object') {
      const restored = save.activeVisit as Visit;
      if (this.npc.getRecord(restored.npcId)) {
        this.visitorId = restored.npcId;
        this.visit = restored;
        this.cashLiters = 999;
        this.cashItemId = restored.purchaseItemId;
        this.cashFuelLiters = 0;
        this.cashFuelCost = 0;
        this.cashSaleMessage = null;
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
      this.nightStats.shots = Number(save.nightStats.shots ?? 0);
      this.nightStats.killersCaught = Number(save.nightStats.killersCaught ?? 0);
      this.nightStats.killersMissed = Number(save.nightStats.killersMissed ?? 0);
      this.nightStats.innocentShots = Number(save.nightStats.innocentShots ?? 0);
      this.nightStats.killersAppeared = Number(save.nightStats.killersAppeared ?? 0);
      this.nightStats.revenue = Number(save.nightStats.revenue ?? 0);
      this.nightStats.expenses = Number(save.nightStats.expenses ?? 0);
      this.nightStats.score = Number(save.nightStats.score ?? 0);
    }
    const activeVisitCount = this.visit.state === 'completed' || this.visit.state === 'departing' ? 0 : 1;
    this.nightStats.visitors = this.nightStats.served
      + this.nightStats.refused
      + this.nightStats.shots
      + this.nightStats.killersMissed
      + activeVisitCount;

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

  private async submitLeaderboardScore(): Promise<void> {
    if (!this.account) return;
    try {
      const saved = await this.account.submitScore({
        nightsSurvived: this.nightsSurvived,
        revenue: Math.max(0, Math.round(this.economy.record.revenue)),
        correctDecisions: this.totalCorrectDecisions,
      });
      if (this.ui.menu?.page === 'night-report') {
        this.ui.menu.message = saved
          ? 'Новый результат сохранён в таблице рейтинга.'
          : 'Рейтинг не изменился: сохранён ваш лучший результат.';
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Неизвестная ошибка.';
      if (this.ui.menu?.page === 'night-report') {
        this.ui.menu.message = `Не удалось обновить рейтинг: ${reason}`;
      }
    }
  }
}
