import { createApp } from "vue";
import { createRouter, createWebHashHistory } from "vue-router";

import App from "./App.vue";
import Home from "./views/Home.vue";
import MineDetail from "./views/MineDetail.vue";

import "./style.css";

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: "/", component: Home },
    { path: "/mine/:id", component: MineDetail, props: true }
  ]
});

createApp(App).use(router).mount("#app");
