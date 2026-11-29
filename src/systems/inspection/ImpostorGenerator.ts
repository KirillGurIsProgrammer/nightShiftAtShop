import type { NPCRecord } from '../../entities/NPC';
import type { ImpostorProfile, ImpostorType } from './DocumentGenerator';

export class ImpostorGenerator {
  generate(npc: NPCRecord, seed: number, night: number): ImpostorProfile {
    const types: ImpostorType[] = [
      'fake-license',
      'borrowed-identity',
      'photo-mismatch',
      'fake-registration',
      'contradictory-documents',
    ];
    const type = types[Math.abs(seed + night * 3 + npc.name.length) % types.length] ?? 'fake-license';
    const aliases = ['Иван Чернов', 'Алексей Соловьёв', 'Михаил Романов', 'Денис Крылов'];
    const legendName = aliases[Math.abs(seed + npc.age) % aliases.length] ?? npc.name;

    const issueMap: Record<ImpostorType, string[]> = {
      'fake-license': ['Срок действия лицензии истёк', 'Орган выдачи не подтверждается'],
      'borrowed-identity': ['Имя в удостоверении отличается от регистрации', 'В базе сохранён другой владелец'],
      'photo-mismatch': ['Фотография не соответствует внешности посетителя'],
      'fake-registration': ['Номер автомобиля отсутствует в базе', 'Цвет автомобиля не совпадает'],
      'contradictory-documents': ['Документы указывают разных владельцев', 'Регистрационная база не подтверждает запись'],
    };

    return { isImpostor: true, type, legendName, issues: issueMap[type] };
  }
}
