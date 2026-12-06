import { GameCommerceWorkflow } from './GameCommerceWorkflow';
import { type DialogueChoice } from '../../systems/dialogue/DialogueManager';

export abstract class GameDialogueWorkflow extends GameCommerceWorkflow {

  protected renderDialogue(): void {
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
      ? `${record.openingLine ?? 'Добрый вечер.'} Мне, пожалуйста, полный бак на колонке ${this.visit.pumpId}.${item ? ` Также нужен товар: ${item.name}.` : ''}`
      : node.npcText;
    if (this.dialogueNodeId === 'greeting' && this.dialogueHistory.length === 0) {
      this.dialogueHistory.push(`Посетитель: ${requestText}`);
    }
    this.visitManager.startConversation(this.visit);
    this.state.setActivity('Разговор с посетителем');
    this.ui.dialogue = { open: true, name: record.name, text: requestText, history: [...this.dialogueHistory], choices };
  }

  protected chooseDialogue(choice: DialogueChoice): void {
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
      const response = choice.nextNodeId ? this.dialogue.getNode(choice.nextNodeId)?.npcText : undefined;
      this.dialogueHistory.push(`Посетитель: ${response ?? 'Передал документы для проверки.'}`);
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

  protected askVisitor(question: string): void {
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
    if (question === 'name') answer = record.answers?.name ?? (this.impostorProfile?.type === 'borrowed-identity' ? this.impostorProfile.legendName : record.name);
    else if (question === 'origin') answer = record.answers?.origin ?? `Я ехал из района «${record.residence}».`;
    else if (question === 'destination') answer = record.answers?.destination ?? 'Следующая остановка — Сосновка.';
    else if (question === 'owner') answer = record.answers?.owner ?? (this.impostorProfile?.type === 'borrowed-identity' ? `Машина принадлежит ${this.impostorProfile.legendName}.` : `Автомобиль оформлен на ${record.name}.`);
    else if (question === 'vehicle') answer = record.answers?.vehicle ?? `${record.vehicle.make} ${record.vehicle.model}, номер ${record.vehicle.plate}, цвет ${record.vehicle.color}.`;

    if (answer) {
      this.dialogueHistory.push(`Вопрос: ${question}`);
      this.dialogueHistory.push(`Ответ: ${answer}`);
    }
    this.askVisitor('menu');
  }
}
