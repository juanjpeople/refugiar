"use client";

import { LocalNotifications } from "@capacitor/local-notifications";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/lib/auth/session";
import { useNow } from "@/hooks/useNow";
import { useI18n } from "@/i18n";
import { db } from "@/lib/db";
import { DEMO_ENABLED } from "@/lib/demo";
import { isAndroidApp } from "@/lib/platform";
import { canSee } from "@/lib/sync/scope";
import { expandEvents, isForViewer } from "./domain";
import { routineTitle } from "./layers";
import { dueDates } from "@/features/garden/schedule";
import { loadReminders, NO_REMINDERS, replaceReminders, useReminders, type ReminderNotice } from "./reminders";

const DAY = 86_400_000;

/**
 * Agenda los avisos locales de Android del perfil actual: los eventos elegidos (o todos) y, si
 * lo pidió, las tareas de proyectos con fecha y lo que toca en la huerta. Se rearma al abrir la
 * app y cuando cambia algo.
 */
export function useCalendarReminders() {
  const user = useCurrentUser();
  const { t, format } = useI18n();
  const router = useRouter();
  const now = useNow();
  const { choices, loaded } = useReminders();
  const active = isAndroidApp() && !DEMO_ENABLED;
  const events = useLiveQuery(() => active ? db.events.toArray() : [], [active]);
  const projects = useLiveQuery(() => active ? db.projects.toArray() : [], [active]);
  const garden = useLiveQuery(() => active ? db.garden.toArray() : [], [active]);
  const choice = user ? choices[user.id] ?? NO_REMINDERS : NO_REMINDERS;
  const visible = user ? (events ?? []).filter(event => (choice.all || choice.events.includes(event.id)) && canSee(user, event) && isForViewer(event, user)) : [];
  const notices: ReminderNotice[] = expandEvents(visible, now, now + 30 * DAY).map(entry => {
    const date = new Date(entry.start);
    if (entry.allDay) date.setHours(9, 0, 0, 0);
    const when = entry.allDay ? format.date(entry.start, { weekday: "long", day: "numeric", month: "long" }) : `${format.date(entry.start, { weekday: "long", day: "numeric" })} · ${format.time(entry.start)}`;
    return { at: date.getTime() - choice.minutes * 60000, title: entry.title, body: t("reminders.eventBody", { when }), route: "calendar" as const };
  });
  if (user && choice.tasks) {
    for (const project of projects ?? []) {
      if (!canSee(user, project) || project.status === "done") continue;
      for (const task of project.workspace?.tasks ?? []) {
        if (task.done || !task.due || !/^\d{4}-\d{2}-\d{2}$/.test(task.due)) continue;
        const at = new Date(`${task.due}T09:00:00`).getTime();
        if (at > now && at < now + 30 * DAY) notices.push({ at, title: task.text.slice(0, 80), body: t("reminders.taskBody", { project: project.name }), route: "projects" });
      }
    }
  }
  if (user && choice.garden) {
    const rows = garden ?? [];
    const today = new Date(now);
    const day = (time: number) => { const d = new Date(time); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    // Un aviso por día con todo lo que toca, para no llenar la barra de notificaciones.
    const byDay = new Map<string, string[]>();
    for (const routine of rows) {
      if (routine.kind !== "routine") continue;
      const target = rows.find(r => r.id === routine.parent);
      if (!target || (target.kind === "lot" && target.stage === "finished")) continue;
      const where = target.kind === "bed" ? target.name : target.kind === "lot" ? target.species : "";
      for (const date of dueDates(routine, rows, day(today.getTime()), day(now + 30 * DAY)))
        byDay.set(date, [...(byDay.get(date) ?? []), `${routineTitle(routine, t)} · ${where}`]);
    }
    for (const [date, items] of byDay) {
      const at = new Date(`${date}T09:00:00`).getTime();
      if (at > now) notices.push({ at, title: t("reminders.gardenTitle", { count: items.length }), body: items.slice(0, 4).join(" · "), route: "garden" });
    }
  }
  const upcoming = notices.filter(notice => notice.at > now).sort((a, b) => a.at - b.at).slice(0, 64);
  const signature = JSON.stringify(upcoming);
  useEffect(() => { loadReminders(); }, []);
  useEffect(() => {
    if (!active || !loaded || events === undefined || projects === undefined || garden === undefined) return;
    const update = () => { if (!document.hidden) void replaceReminders(JSON.parse(signature), t("reminders.channel"), user?.id ?? null); };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [active, signature, loaded, events, projects, garden, choices, user?.id, t]);
  useEffect(() => {
    if (!active) return;
    const listener = LocalNotifications.addListener("localNotificationActionPerformed", action => {
      const route = action.notification.extra?.route;
      if (route === "calendar") router.push("/calendario");
      if (route === "projects") router.push("/proyectos");
      if (route === "garden") router.push("/huerta");
    });
    return () => { void listener.then(handle => handle.remove()); };
  }, [active, router]);
}
