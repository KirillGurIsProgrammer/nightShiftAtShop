<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import type { GameUIState } from './MenuState';

const props = defineProps<{ ui: GameUIState }>();
const computerContent = ref<HTMLElement | null>(null);

watch(() => props.ui.menu, async () => {
  await nextTick();
  if (computerContent.value) computerContent.value.scrollTop = 0;
});

function setSetting(key: 'musicVolume' | 'sfxVolume' | 'ambientVolume', event: Event): void {
  const target = event.target as HTMLInputElement;
  props.ui.onSettingsChange(key, Number(target.value));
}

function setFullscreen(event: Event): void {
  const target = event.target as HTMLInputElement;
  props.ui.onSettingsChange('fullscreen', target.checked);
}
</script>

<template>
  <main id="app" aria-label="NIGHT SHIFT game">
    <section v-if="ui.mainMenu.open" class="main-menu" aria-label="Главное меню">
      <div class="menu-atmosphere" aria-hidden="true">
        <div class="menu-rain"></div>
        <div class="menu-station"><span class="station-sign">24&nbsp;&nbsp; НОЧНАЯ ЗАПРАВКА</span><i></i><b></b></div>
      </div>

      <div class="menu-content">
        <header class="menu-brand">
          <p>СЕСТРИНСКИЙ ТРАКТ · СТАНЦИЯ 04</p>
          <h1>NIGHT SHIFT</h1>
          <span>ВИДЕОИГРА</span>
        </header>

        <nav v-if="ui.mainMenu.panel === 'main'" class="menu-navigation" aria-label="Меню игры">
          <button class="menu-primary" @click="ui.onAction('start-infinite')"><span>БЕСКОНЕЧНЫЙ РЕЖИМ</span><small>НАЧАТЬ СМЕНУ</small></button>
          <button v-if="ui.mainMenu.hasSave" @click="ui.onAction('continue-save')">ПРОДОЛЖИТЬ · НОЧЬ {{ ui.mainMenu.saveNight }}</button>
          <button @click="ui.onAction('open-settings')">НАСТРОЙКИ</button>
          <button class="menu-exit" @click="ui.onAction('exit-game')">ВЫХОД</button>
        </nav>

        <section v-else-if="ui.mainMenu.panel === 'save-confirm'" class="menu-panel save-confirm">
          <h2>СОХРАНЕНИЕ НАЙДЕНО</h2>
          <p>Сохранённая смена остановилась на ночи {{ ui.mainMenu.saveNight }}.</p>
          <button class="menu-primary" @click="ui.onAction('continue-save')">ПРОДОЛЖИТЬ</button>
          <button @click="ui.onAction('new-game-confirm')">НАЧАТЬ НОВУЮ ИГРУ</button>
          <button class="menu-back" @click="ui.onAction('menu-back')">НАЗАД</button>
        </section>

        <section v-else class="menu-panel settings-panel">
          <h2>НАСТРОЙКИ</h2>
          <label>Музыка <output>{{ ui.settings.musicVolume }}%</output><input type="range" min="0" max="100" :value="ui.settings.musicVolume" @input="setSetting('musicVolume', $event)"></label>
          <label>Эффекты <output>{{ ui.settings.sfxVolume }}%</output><input type="range" min="0" max="100" :value="ui.settings.sfxVolume" @input="setSetting('sfxVolume', $event)"></label>
          <label>Окружение <output>{{ ui.settings.ambientVolume }}%</output><input type="range" min="0" max="100" :value="ui.settings.ambientVolume" @input="setSetting('ambientVolume', $event)"></label>
          <label class="fullscreen-setting"><span>Полноэкранный режим</span><input type="checkbox" :checked="ui.settings.fullscreen" @change="setFullscreen"></label>
          <button class="menu-back" @click="ui.onAction('menu-back')">НАЗАД</button>
        </section>
      </div>
      <footer class="menu-footer"><span>СТАНЦИЯ 04</span><span>СИСТЕМНОЕ ВРЕМЯ {{ ui.hud.time }}</span></footer>
    </section>

    <div id="game-root" :class="{ 'menu-only': ui.screen === 'menu', 'horror-glitch': ui.horrorHudCorruption.active }">
      <div id="canvas-host"></div>
      <div class="focus-backdrop"></div>

      <div id="hud" aria-live="polite">
        <section class="hud-panel">
          <span>НОЧЬ {{ ui.hud.night }}</span>
          <time>{{ ui.horrorHudCorruption.time || ui.hud.time }}</time>
          <span>{{ ui.hud.money.toLocaleString('ru-RU') }} ₽</span>
          <span>{{ ui.hud.score.toLocaleString('ru-RU') }} очков</span>
          <span>ПАТРОНЫ {{ ui.hud.ammo }}/2</span>
        </section>
        <section class="activity-panel">{{ ui.horrorHudCorruption.activity || ui.hud.activity }}</section>
      </div>

      <div class="tooltip" :class="{ visible: ui.tooltipVisible }">{{ ui.tooltip }}</div>
      <button class="save-button" @click="ui.onAction('save')">{{ ui.saveLabel }}</button>

      <section v-if="ui.paused" class="pause-overlay" aria-label="Игра на паузе">
        <div class="pause-panel">
          <h1>ПАУЗА</h1>
          <p>Смена остановлена</p>
          <button @click="ui.onTogglePause">Продолжить</button>
        </div>
      </section>

      <section
        class="computer-shell"
        :class="{ open: ui.computerOpen, focused: ui.computerFocused }"
        aria-label="Компьютер оператора"
      >
        <template v-if="ui.menu?.page === 'desktop'">
          <header class="computer-desktop-header">
            <div><strong>STATION OS</strong><span>ЗАПРАВКА №04</span></div>
            <time>{{ ui.hud.time }}</time>
            <button title="Закрыть компьютер" aria-label="Закрыть компьютер" @click="ui.onAction('close-computer')">×</button>
          </header>
          <main class="computer-desktop">
            <aside class="computer-system">
              <b>НОЧЬ {{ ui.hud.night }}</b>
              <span>БАЛАНС</span>
              <strong>{{ ui.computerBalance.toLocaleString('ru-RU') }} ₽</strong>
              <div class="system-state"><i></i> СИСТЕМА АКТИВНА</div>
              <p>Новый посетитель ожидает обслуживания.</p>
            </aside>
            <section class="computer-icons">
              <button @click="ui.onAction('open-panel', 'database')"><span class="icon-face">▦</span><b>База данных</b><em>LOCAL_DB</em></button>
              <button @click="ui.onAction('open-panel', 'messenger')"><span class="icon-face">✉</span><b>Сообщения</b><em>Чат</em></button>
              <button @click="ui.onAction('open-panel', 'cash')"><span class="icon-face">₽</span><b>Касса</b><em>Операции</em></button>
              <button @click="ui.onAction('open-panel', 'visitors')"><span class="icon-face">♙</span><b>Посетители</b><em>Визиты</em></button>
            </section>
          </main>
          <footer class="computer-status"><span>СТАНЦИЯ 04</span><span>{{ ui.hud.time }}</span><span>ON-LINE</span></footer>
        </template>

        <template v-else-if="ui.menu">
          <header class="computer-titlebar">
            <span>{{ ui.menu.title }}</span>
            <nav>
              <button title="Рабочий стол" @click="ui.onAction('desktop')">_</button>
              <button title="Свернуть" @click="ui.onAction('close-computer')">×</button>
            </nav>
          </header>
          <main ref="computerContent" class="computer-content" :class="{ 'inspection-layout': ui.menu.page === 'documents', 'cash-layout': ui.menu.page === 'cash' }">
            <p v-if="ui.menu.message">{{ ui.menu.message }}</p>

            <div v-if="ui.menu.cards?.length" class="menu-cards">
              <div v-for="card in ui.menu.cards" :key="card.title" class="database-card">
                <strong>{{ card.title }}</strong>
                <span v-for="detail in card.details" :key="detail">{{ detail }}</span>
              </div>
            </div>

            <dl v-if="ui.menu.rows?.length" class="legacy-grid">
              <template v-for="row in ui.menu.rows" :key="row.label">
                <dt>{{ row.label }}</dt><dd>{{ row.value }}</dd>
              </template>
            </dl>

            <div v-if="ui.menu.documents?.length" class="document-stack">
              <article v-for="document in ui.menu.documents" :key="document.title" class="document-card">
                <strong>{{ document.title }}</strong>
                <span>{{ document.ownerName }}</span>
                <span>{{ document.plate }}</span>
                <span>{{ document.vehicleModel }}</span>
                <span>До: {{ document.expiryDate }}</span>
                <span v-for="detail in document.details ?? []" :key="detail">{{ detail }}</span>
              </article>
            </div>

            <div v-if="ui.menu.entries?.length" :class="ui.menu.page === 'cash' ? 'cash-item-grid' : ui.menu.page === 'shop' ? 'shop-grid' : 'pump-grid'">
              <button
                v-for="entry in ui.menu.entries"
                :key="entry.id"
                :class="{ selected: entry.selected }"
                :disabled="entry.disabled"
                :aria-pressed="ui.menu.page === 'cash' ? Boolean(entry.selected) : undefined"
                @click="ui.onAction(ui.menu?.entryAction ?? '', entry.id)"
              >
                <strong>{{ entry.title }}</strong><span>{{ entry.detail }}</span>
              </button>
            </div>

            <div v-if="ui.menu.actions?.length" class="computer-actions">
              <button
                v-for="action in ui.menu.actions"
                :key="`${action.action}-${action.payload ?? action.label}`"
                :class="{ danger: action.danger }"
                :disabled="action.disabled"
                :title="action.disabled ? action.disabledReason ?? 'Сначала выполните необходимые действия' : undefined"
                @click="ui.onAction(action.action, action.payload)"
              >{{ action.label }}</button>
            </div>
          </main>
          <footer class="computer-status"><span>СТАНЦИЯ 04</span><span>{{ ui.hud.time }}</span><span>ON-LINE</span></footer>
        </template>
      </section>

      <section class="noticeboard-overlay" :class="{ open: ui.noticeboardOpen }">
        <header>
          <strong>ОБЪЯВЛЕНИЯ ДЛЯ НОЧНОГО ОПЕРАТОРА</strong>
          <button @click="ui.onAction('return-to-visitor')">Вернуться к посетителю</button>
        </header>
        <article
          v-for="(notice, index) in ui.notices"
          :key="notice.title"
          :class="{ corrupted: ui.horrorNoticeboardCorrupted && index === 0 }"
        >
          <b>{{ ui.horrorNoticeboardCorrupted && index === 0 ? 'НЕ ОТКРЫВАЙ ОКНО' : notice.title }}</b>
          <p>{{ ui.horrorNoticeboardCorrupted && index === 0
            ? 'Если снаружи произнесут ваше имя — не отвечайте. Не смотрите в стекло. Отметьте время.'
            : notice.text }}</p>
        </article>
      </section>

      <section class="visitor-dialogue" :class="{ open: ui.dialogue.open }">
        <header><span>{{ ui.dialogue.name }}</span><button aria-label="Закрыть диалог" @click="ui.onAction('close-dialogue')">×</button></header>
        <div class="dialogue-history"><span v-for="(line, index) in ui.dialogue.history.slice(-3)" :key="index">{{ line }}</span></div>
        <blockquote>{{ ui.dialogue.text }}</blockquote>
        <div class="dialogue-choices">
          <button v-for="choice in ui.dialogue.choices" :key="choice.id" @click="ui.onDialogueChoice(choice)">
            {{ choice.text }}
          </button>
        </div>
      </section>

      <div v-if="ui.fatalError" class="fatal-error"><h1>Не удалось запустить игру</h1><p>{{ ui.fatalError }}</p></div>
    </div>
  </main>
</template>
