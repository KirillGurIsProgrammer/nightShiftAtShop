import { createApp, reactive } from 'vue';
import './style.css';
import { Application } from 'pixi.js';
import { EventBus } from './core/EventBus';
import { GameState } from './core/GameState';
import { SaveManager } from './persistence/SaveManager';
import App from './ui/App.vue';
import { createGameUIState } from './ui/MenuState';
import { GameSession } from './bootstrap/GameSession';
import { MenuController } from './bootstrap/MenuController';

const ui = reactive(createGameUIState());
createApp(App, { ui }).mount('#mount');

const application = new Application();
const events = new EventBus();
const state = new GameState();
const saves = new SaveManager();
const session = new GameSession(application, events, state, ui);
const menu = new MenuController(ui, saves, (continueSave) => session.launch(continueSave));

void menu.prepare();
