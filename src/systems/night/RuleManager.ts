export type RuleCategory = 'documents' | 'vehicles' | 'registration' | 'age' | 'visitor' | 'temporary';
export type RuleLevel = 'simple' | 'medium' | 'complex';

export interface ActiveRule {
  id: string;
  night: number;
  category: RuleCategory;
  level: RuleLevel;
  title: string;
  description: string;
  active: boolean;
}

export class RuleManager {
  private activeRules: ActiveRule[] = [];
  private history: ActiveRule[] = [];

  generate(night: number, seed = 1701): ActiveRule[] {
    this.activeRules.forEach((rule) => this.history.push({ ...rule, active: false }));

    const rules: ActiveRule[] = [];
    rules.push({
      id: `night-${night}-expired`, night, category: 'documents', level: 'simple', active: true,
      title: 'ПРОВЕРКА СРОКА ДЕЙСТВИЯ',
      description: 'Не обслуживать документы с истёкшим сроком действия.',
    });

    if (night >= 2) {
      const series = ['АВ', 'КО', 'МТ'][Math.abs(seed + night) % 3];
      rules.push({
        id: `night-${night}-plate-series`, night, category: 'vehicles', level: 'medium', active: true,
        title: 'ОСОБОЕ ПРЕДУПРЕЖДЕНИЕ',
        description: `Дополнительно проверять автомобили с серией номера «${series}». При сомнении свериться с базой.`,
      });
    }

    if (night >= 3) {
      rules.push({
        id: `night-${night}-owner`, night, category: 'registration', level: night >= 5 ? 'complex' : 'medium', active: true,
        title: 'СОВПАДЕНИЕ ВЛАДЕЛЬЦА',
        description: 'Имя владельца автомобиля должно совпадать в паспорте, регистрации и базе данных.',
      });
    }

    if (night >= 4) {
      rules.push({
        id: `night-${night}-temporary`, night, category: 'temporary', level: 'complex', active: true,
        title: 'ВРЕМЕННЫЕ УДОСТОВЕРЕНИЯ',
        description: 'Временное удостоверение требует дополнительного разрешения на доске или в базе.',
      });
    }

    this.activeRules = rules;
    this.history.push(...rules.map((rule) => ({ ...rule })));
    return rules.map((rule) => ({ ...rule }));
  }

  getActiveRules(): ActiveRule[] {
    return this.activeRules.map((rule) => ({ ...rule }));
  }

  getHistory(): ActiveRule[] {
    return this.history.map((rule) => ({ ...rule }));
  }

  cancelRule(id: string): void {
    const rule = this.activeRules.find((candidate) => candidate.id === id);
    if (!rule) return;
    rule.active = false;
    this.history.push({ ...rule });
  }
}
