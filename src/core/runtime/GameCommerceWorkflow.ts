import { GameVisitWorkflow } from './GameVisitWorkflow';
import { getVisitCompletionBlocker } from '../../systems/npc/VisitManager';

export abstract class GameCommerceWorkflow extends GameVisitWorkflow {

  protected selectCashItem(itemId: string): void {
    if (this.visit.purchaseItemId && this.visit.progress.purchaseCompleted) return;
    if (!this.shop.getItems().some((item) => item.id === itemId)) return;
    this.cashItemId = itemId;
    this.renderCash();
  }

  protected setCashLiters(liters: number): void {
    if (!Number.isFinite(liters) || liters <= 0 || this.visit.progress.fuelingCompleted) return;
    this.cashLiters = Math.trunc(liters);
    this.renderCash();
  }

  protected renderFuel(): void {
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

  protected selectPump(pumpId: number): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;
    const tankNeeded = Math.ceil(record.vehicle.tankCapacity - record.vehicle.fuelLevel);

    if (pumpId !== this.visit.pumpId) {
      this.economy.adjustReputation(-3);
      this.nightStats.expenses += 100;
      this.economy.addExpense('fines', 100);
      this.syncBalance();
      this.setTitle('ЗАПРАВКА / НЕВЕРНАЯ КОЛОНКА', { page: 'result', message: `Посетитель просил колонку ${this.visit.pumpId}. Репутация снижена.`, actions: [{ label: 'Повторить', action: 'retry-fuel' }] });
      return;
    }

    if (tankNeeded <= 0) {
      this.visitManager.finishFueling(this.visit);
      if (this.visit.purchaseItemId) {
        this.setTitle('ЗАПРАВКА / БАК УЖЕ ПОЛОН', {
          page: 'result',
          message: 'Заправка не требуется. Перейдите к оформлению товара.',
          actions: [{ label: 'Перейти к оплате товара', action: 'cash' }],
        });
      } else {
        this.visit.progress.paymentCompleted = true;
        this.visitManager.completePayment(this.visit);
        this.setTitle('ОБСЛУЖИВАНИЕ ЗАВЕРШЕНО', {
          page: 'result',
          message: 'Бак уже полный, дополнительная оплата топлива не требуется.',
          actions: [{ label: 'Завершить обслуживание', action: 'complete' }],
        });
      }
      return;
    }

    const result = this.fuel.dispense(pumpId, record.vehicle.fuelType, record.vehicle.tankCapacity, record.vehicle.fuelLevel, tankNeeded);
    if (!result.success) {
      if (result.reason === 'wrong_fuel' || result.reason === 'broken') {
        this.economy.adjustReputation(-3);
        this.nightStats.expenses += 100;
        this.economy.addExpense('fines', 100);
        this.syncBalance();
      }
      this.setTitle('ЗАПРАВКА / ОШИБКА', { page: 'result', message: `Причина: ${result.reason ?? 'ошибка'}.`, actions: [{ label: 'Повторить', action: 'retry-fuel' }] });
      return;
    }
    record.vehicle.fuelLevel += result.liters;
    this.economy.addRevenue(result.cost);
    this.nightStats.revenue += result.cost;
    this.cashFuelLiters = result.liters;
    this.cashFuelCost = result.cost;
    this.syncBalance();
    this.visitManager.finishFueling(this.visit);

    if (this.visit.purchaseItemId) {
      this.setTitle('ЗАПРАВКА / ЗАВЕРШЕНО', { page: 'result', message: `Выдано ${result.liters} л. Сумма: ${result.cost} ₽.`, actions: [{ label: 'Оформить товар', action: 'cash' }] });
    } else {
      this.visit.progress.paymentCompleted = true;
      this.visitManager.completePayment(this.visit);
      this.setTitle('ЗАПРАВКА / ЗАВЕРШЕНО', { page: 'result', message: `Выдано ${result.liters} л. Оплата: ${result.cost} ₽.`, actions: [{ label: 'Завершить обслуживание', action: 'complete' }] });
    }
  }

  protected renderShop(): void {
    this.state.setActivity('Продажа товаров');
    this.setTitle('МАГАЗИН / НОВАЯ ПРОДАЖА', {
      page: 'shop', entryAction: 'sell-item',
      entries: this.shop.getItems().map((item) => ({ id: item.id, title: item.name, detail: `${item.salePrice} ₽ · остаток ${item.stock}`, disabled: item.stock <= 0 })),
      actions: [{ label: 'Завершить визит', action: 'next' }],
    });
  }

  protected sellItem(itemId: string): void {
    const itemBefore = this.shop.getItems().find((item) => item.id === itemId);
    const result = this.shop.sell(itemId, 1);
    if (!result.success) {
      this.setTitle('МАГАЗИН / НЕДОСТУПНО', { page: 'result', message: 'Товар закончился или не найден.', actions: [{ label: 'Назад', action: 'retry-shop' }] });
      return;
    }
    this.economy.addRevenue(result.cost);
    this.nightStats.revenue += result.cost;
    this.syncBalance();
    this.journal.push(`Продан товар: ${itemBefore?.name ?? itemId}`);
    this.renderShop();
  }

  protected renderCash(): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record) return;

    const pumpId = this.visit.pumpId;
    const pump = this.fuel.getPump(pumpId);
    const requested = this.shop.getItems().find((item) => item.id === this.visit.purchaseItemId);
    const selectedItem = this.shop.getItems().find((item) => item.id === this.cashItemId);
    const fuelingCompleted = this.visit.progress.fuelingCompleted;
    const purchaseCompleted = this.visit.progress.purchaseCompleted;
    const completionBlocker = getVisitCompletionBlocker(this.visit);
    const fuelAuthorized = this.visit.progress.serviceAuthorized;
    const tankNeeded = Math.max(0, Math.ceil(record.vehicle.tankCapacity - record.vehicle.fuelLevel));
    const litersToDispense = Math.min(this.cashLiters, tankNeeded);
    const hasRequestedItem = Boolean(this.visit.purchaseItemId);
    const canSellSelectedItem = Boolean(
      selectedItem
      && selectedItem.stock > 0
      && (!hasRequestedItem || !purchaseCompleted),
    );
    const fuelStatus = fuelingCompleted
      ? '✓ ЗАПРАВКА ЗАВЕРШЕНА'
      : fuelAuthorized ? 'ОЖИДАЕТ ЗАПРАВКИ' : 'СНАЧАЛА ОДОБРИТЕ ДОКУМЕНТЫ';
    const fuelDetails = fuelingCompleted
      ? [`Колонка ${pumpId} · ${pump?.fuelType === 'diesel' ? 'дизель' : 'бензин'}`, `Выдано: ${this.cashFuelLiters > 0 ? `${this.cashFuelLiters} л` : 'заправка отмечена выполненной'}`, `Оплачено: ${this.cashFuelCost > 0 ? `${this.cashFuelCost} ₽` : 'сумма не сохранена'}`]
      : [`Колонка ${pumpId} · ${pump?.fuelType === 'diesel' ? 'дизель' : 'бензин'}`, `Объём: ${litersToDispense} л${this.cashLiters >= 999 ? ' · полный бак' : ''}`, fuelAuthorized ? 'Заправка ещё не выполнена' : 'Заправка доступна после одобрения документов'];
    const itemDetails = purchaseCompleted && hasRequestedItem
      ? [this.cashSaleMessage ?? `Заказанный товар «${requested?.name ?? 'товар'}» оформлен`]
      : [
          requested ? `Клиент просит: ${requested.name} · ${requested.salePrice} ₽` : 'Клиент не заказывал товар — можно выбрать товар из списка',
          selectedItem ? `Выбрано: ${selectedItem.name} · ${selectedItem.salePrice} ₽` : 'Выберите товар из списка',
          ...(this.cashSaleMessage ? [this.cashSaleMessage] : []),
        ];

    this.setTitle('КАССА · ОПЛАТА ВИЗИТА', {
      page: 'cash',
      cards: [
        { title: `ШАГ 1 · ТОПЛИВО · ${fuelStatus}`, details: fuelDetails },
        { title: `ШАГ 2 · ТОВАР · ${purchaseCompleted && hasRequestedItem ? 'ГОТОВО' : 'ВЫБОР / ПРОДАЖА'}`, details: itemDetails },
      ],
      rows: [{ label: 'Посетитель', value: record.name }, { label: 'Баланс', value: `${this.economy.record.balance} ₽` }],
      entries: requested && purchaseCompleted ? [] : (requested ? [requested] : this.shop.getItems()).map((item) => ({
          id: item.id,
          title: item.name,
          detail: `${item.salePrice} ₽ · остаток ${item.stock}${item.id === this.cashItemId ? ' · ВЫБРАНО' : ''}`,
          disabled: item.stock <= 0,
          selected: item.id === this.cashItemId,
        })),
      entryAction: 'cash-select-item',
      actions: [
        ...(!fuelingCompleted ? [
          { label: `Полный бак${this.cashLiters >= 999 ? ' ✓' : ''}`, action: 'cash-set-liters', payload: 999 },
          { label: `10 л${this.cashLiters === 10 ? ' ✓' : ''}`, action: 'cash-set-liters', payload: 10 },
          { label: `20 л${this.cashLiters === 20 ? ' ✓' : ''}`, action: 'cash-set-liters', payload: 20 },
          {
            label: !fuelAuthorized
              ? 'Ожидает одобрения'
              : tankNeeded > 0 ? `Заправить ${litersToDispense} л` : 'Подтвердить: бак полный',
            action: 'cash-fuel',
            disabled: !fuelAuthorized,
            disabledReason: 'Сначала одобрите документы посетителя',
          },
        ] : []),
        {
          label: requested
            ? purchaseCompleted ? 'Заказанный товар уже продан' : selectedItem ? `Продать ${selectedItem.name} · ${selectedItem.salePrice} ₽` : 'Выберите заказанный товар'
            : selectedItem ? `Продать ${selectedItem.name} · ${selectedItem.salePrice} ₽` : 'Выберите товар для продажи',
          action: 'cash-sell',
          disabled: !canSellSelectedItem,
          disabledReason: requested && purchaseCompleted
            ? 'Заказ уже оформлен'
            : !selectedItem ? 'Выберите товар в списке выше' : 'Товар закончился',
        },
        {
          label: 'Завершить обслуживание',
          action: 'complete',
          disabled: completionBlocker !== null,
          disabledReason: completionBlocker ?? undefined,
        },
      ],
    });
  }

  protected sellRequestedItem(): void {
    const requested = this.shop.getItems().find((item) => item.id === this.visit.purchaseItemId);
    if (!requested || this.visit.progress.purchaseCompleted) return;
    const sale = this.shop.sell(requested.id, 1);
    if (!sale.success) return;
    this.economy.addRevenue(sale.cost);
    this.nightStats.revenue += sale.cost;
    this.syncBalance();
    this.visitManager.completePurchase(this.visit);
    this.visitManager.completePayment(this.visit);
    this.journal.push(`Посетитель приобрёл товар: ${requested.name}`);
    this.renderCash();
  }

  protected performCashFuel(): void {
    const record = this.npc.getRecord(this.visitorId);
    if (!record || !this.visit.progress.serviceAuthorized || this.visit.progress.fuelingCompleted) return;

    const pumpId = this.visit.pumpId;
    const pump = this.fuel.getPump(pumpId);
    if (!pump || pump.fuelType !== record.vehicle.fuelType) {
      this.economy.adjustReputation(-3);
      this.nightStats.expenses += 100;
      this.economy.addExpense('fines', 100);
      this.syncBalance();
      this.setTitle('КАССА / ОШИБКА ОБСЛУЖИВАНИЯ', { page: 'result', message: 'Неправильная колонка или тип топлива. Репутация снижена.', actions: [{ label: 'Вернуться в кассу', action: 'cash' }] });
      return;
    }

    const tankNeeded = Math.ceil(record.vehicle.tankCapacity - record.vehicle.fuelLevel);
    if (tankNeeded <= 0) {
      this.visitManager.finishFueling(this.visit);
      if (!this.visit.purchaseItemId) this.visitManager.completePayment(this.visit);
      this.renderCash();
      return;
    }
    const result = this.fuel.dispense(pumpId, record.vehicle.fuelType, record.vehicle.tankCapacity, record.vehicle.fuelLevel, Math.min(this.cashLiters, tankNeeded));
    if (!result.success) {
      this.setTitle('КАССА / ТОПЛИВО НЕДОСТУПНО', { page: 'result', message: 'Выдача топлива невозможна.', actions: [{ label: 'Вернуться в кассу', action: 'cash' }] });
      return;
    }

    record.vehicle.fuelLevel += result.liters;
    this.economy.addRevenue(result.cost);
    this.nightStats.revenue += result.cost;
    this.cashFuelLiters = result.liters;
    this.cashFuelCost = result.cost;
    this.syncBalance();
    this.visitManager.finishFueling(this.visit);
    this.state.setActivity('Заправка завершена — оформление товара');

    if (this.visit.purchaseItemId) {
      this.renderCash();
    } else {
      this.visit.progress.paymentCompleted = true;
      this.visitManager.completePayment(this.visit);
      this.renderCash();
    }
  }

  protected sellSelectedItem(): void {
    if (!this.cashItemId) {
      this.setTitle('КАССА / ТОВАР НЕ ВЫБРАН', { page: 'result', message: 'Выберите товар из списка магазина.', actions: [{ label: 'Вернуться в кассу', action: 'cash' }] });
      return;
    }
    const item = this.shop.getItems().find((candidate) => candidate.id === this.cashItemId);
    if (!item) return;
    if (this.visit.purchaseItemId && (this.visit.progress.purchaseCompleted || item.id !== this.visit.purchaseItemId)) {
      this.renderCash();
      return;
    }
    const sale = this.shop.sell(item.id, 1);
    if (!sale.success) {
      this.setTitle('КАССА / НЕТ ТОВАРА', { page: 'result', message: 'Выбранный товар закончился.', actions: [{ label: 'Вернуться в кассу', action: 'cash' }] });
      return;
    }
    this.economy.addRevenue(sale.cost);
    this.nightStats.revenue += sale.cost;
    this.cashSaleMessage = `Продано: ${item.name} · ${sale.cost} ₽`;
    this.syncBalance();
    this.visitManager.completePurchase(this.visit);
    this.visitManager.completePayment(this.visit);
    this.journal.push(`Через кассу продан товар: ${item.name}`);
    this.renderCash();
  }
}
