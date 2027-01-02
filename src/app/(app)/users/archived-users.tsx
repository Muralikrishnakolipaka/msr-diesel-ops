"use client";

import { useState } from "react";
import type { FormState } from "@/app/form-state";
import { restoreUser } from "../actions";
import { UserForm, type UserAssignment, type UserChoices } from "./user-fields";

interface ArchivedUser extends UserAssignment {
  id: string;
  phoneNumber: string;
  roleName: string;
}

/** Keep the new temporary password visible even after a restored account leaves this list. */
export function ArchivedUsers({ people, choices }: { people: ArchivedUser[]; choices: UserChoices }) {
  const [result, setResult] = useState<FormState>({});
  return (
    <details className="panel">
      <summary>Deleted users ({people.length})</summary>
      <p className="hint">Deleted accounts retain their historical records and mobile numbers. Restore only for the same person; never reuse a past person&apos;s identity for someone else.</p>
      {result.message && <p className="form__done" role="status">{result.message}{result.secret && <strong className="form__secret">{result.secret}</strong>}</p>}
      {people.map(person => <details className="panel" key={person.id}>
        <summary><strong>{person.name}</strong><span>{person.phoneNumber} · {person.roleName} · deleted</span></summary>
        <UserForm {...choices} user={person} action={restoreUser.bind(null, person.id)} submit="Restore account" restore onCompleted={completed => setResult({ ...completed, message: `${person.name}: ${completed.message}` })} />
      </details>)}
      {!people.length && <p>No deleted accounts.</p>}
    </details>
  );
}
