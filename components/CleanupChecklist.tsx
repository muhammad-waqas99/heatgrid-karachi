"use client";

import { useCallback, type FormEvent } from "react";
import { getCleanupTasks, manageCleanupTask } from "@/lib/operations";
import { useOperation } from "./useOperation";
import { useActionId, useMutation } from "./useMutation";
import { DataNotice } from "./DataNotice";

export function CleanupChecklist({ eventId, admin = false, active }: { eventId: string; admin?: boolean; active: boolean }) {
  const load = useCallback(() => getCleanupTasks(eventId), [eventId]);
  const { data, error, refresh } = useOperation(load);
  const mutation = useMutation();
  const idFor = useActionId();

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title")).trim();
    const id = idFor({ eventId, title });
    if (await mutation.run(() => manageCleanupTask({ id, event_id: eventId, action: "add", title }), refresh, "Task added.")) {
      idFor({ completed: id });
      form.reset();
    }
  }

  return (
    <section className="entry stack">
      <h3>Crew checklist</h3>
      {error && <DataNotice error retry={() => void refresh()}>{error}</DataNotice>}
      {!data && !error && <DataNotice loading>Loading cleanup tasks…</DataNotice>}
      {data?.length === 0 && <p>No tasks have been added.</p>}
      {data?.map((task) => (
        <div key={task.id} className="row wrap between">
          <span>{task.title} · {task.completed_at ? "Done" : "Open"}</span>
          {active && (!task.completed_at || admin) && (
            <button type="button" className="plain" disabled={mutation.pending} onClick={() => void mutation.run(
              () => manageCleanupTask({ id: task.id, event_id: eventId, action: task.completed_at ? "reopen" : "complete" }),
              refresh, "Task updated.",
            )}>{task.completed_at ? "Reopen" : "Mark done"}</button>
          )}
        </div>
      ))}
      {admin && active && data && (
        <form className="row wrap" onSubmit={add}>
          <label className="field">New crew task<input name="title" required minLength={3} maxLength={100} /></label>
          <button className="btn outline" disabled={mutation.pending}>Add task</button>
        </form>
      )}
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
    </section>
  );
}
