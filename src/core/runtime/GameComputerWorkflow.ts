import { GameDialogueWorkflow } from './GameDialogueWorkflow';
import type { MenuContent } from '../../ui/MenuState';

export abstract class GameComputerWorkflow extends GameDialogueWorkflow {

  protected handleAction(action: string, payload?: string | number): void {
    switch (action) {
      case 'open-panel':
        this.openPanel(String(payload ?? ''));
        break;
      case 'desktop':
        this.openComputer();
        break;
      case 'close-computer':
        this.closeComputer();
        this.events.emit('attention.mode', { mode: 'visitor' });
        break;
      case 'return-to-visitor':
        this.events.emit('attention.mode', { mode: 'visitor' });
        break;
      case 'close-dialogue':
        this.ui.dialogue.open = false;
        break;
      case 'save':
        void this.save().then(() => {
          this.ui.saveLabel = 'Сохранено';
          window.setTimeout(() => {
            this.ui.saveLabel = 'Сохранить';
          }, 1300);
        });
        break;
      case 'documents':
        this.renderDocuments();
        break;
      case 'approve':
        this.resolveVisit('approve');
        break;
      case 'refuse':
        this.resolveVisit('refuse');
        break;
      case 'shoot':
        this.shootVisitor();
        break;
      case 'back':
        this.renderComputer();
        break;
      case 'fuel':
      case 'retry-fuel':
        this.renderFuel();
        break;
      case 'complete':
        this.completeVisit();
        break;
      case 'retry-shop':
        this.renderShop();
        break;
      case 'cash':
        this.renderCash();
        break;
      case 'cash-select-item':
        this.selectCashItem(String(payload ?? ''));
        break;
      case 'cash-set-liters':
        this.setCashLiters(Number(payload));
        break;
      case 'cash-fuel':
        this.performCashFuel();
        break;
      case 'cash-sell':
        this.sellSelectedItem();
        break;
      case 'select-pump':
        this.selectPump(Number(payload));
        break;
      case 'sell-item':
        this.sellItem(String(payload ?? ''));
        break;
      case 'next':
        this.nextVisitor();
        break;
      case 'sell':
        this.sellRequestedItem();
        break;
      case 'inspect':
        this.events.emit('attention.mode', { mode: 'outside' });
        break;
      case 'dialogue':
        this.renderDialogue();
        break;
      case 'confirm':
        this.journal.push('Получены и подтверждены инструкции начальства');
        this.renderMessenger();
        break;
      case 'ask-visitor':
        this.askVisitor(String(payload ?? 'menu'));
        break;
      case 'next-night':
        this.startNextNight();
        break;
      default: throw new Error(`Неизвестное действие меню: ${action}`);
    }
  }

  protected syncBalance(): void {
    this.state.shift.money = this.economy.record.balance;
    this.ui.computerBalance = this.economy.record.balance;
  }

  protected openPanel(name: string): void {
    switch (name) {
      case 'database':
        this.renderComputer();
        break;
      case 'messenger':
        this.renderMessenger();
        break;
      case 'cash':
        this.renderCash();
        break;
      case 'visitor':
        this.startDialogue();
        break;
      case 'visitors':
        this.renderVisitors();
        break;
    }
  }

  protected setTitle(title: string, content: Omit<MenuContent, 'title'>): void {
    this.ui.computerOpen = true;
    this.ui.computerFocused = true;
    this.ui.menu = { ...content, title, page: content.page };
  }

  protected renderComputer(): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    this.state.setActivity('Проверка базы данных');
    this.setTitle('База данных — посетители', {
      page: 'database',
      cards: [{ 
          title: record.name, details: [
            `${record.age} лет · ${record.residence}`, 
            `Профессия: ${record.profession}`, 
            `Автомобиль: ${record.vehicle.make} ${record.vehicle.model}, 
            ${record.vehicle.color}`, 
            `Номер: ${record.vehicle.plate}`
          ]
      }],
      actions: [{ label: 'Проверить документы', action: 'documents' }],
    });
  }

  protected renderMessenger(): void {
    this.setTitle('СООБЩЕНИЯ / НАЧАЛЬСТВО', {
      page: 'messenger',
      cards: [
        { 
          title: '02:14 · Начальство', 
          details: ['Сверяйте номер автомобиля с документами. При несоответствии не обслуживайте.'] 
        }, { 
          title: '02:21 · Диспетчер', 
          details: ['Не передавайте сведения о посетителях по личным каналам.'] 
        }
      ],
      actions: [{ label: 'Подтвердить инструкции', action: 'confirm' }],
    });
  }
}
