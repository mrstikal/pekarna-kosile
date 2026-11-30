'use client';

import type { EmployeeDto, EmployeeRole } from '@bakery/contracts';
import { useEffect, useState } from 'react';
import { RequireRole } from '@/components/auth/RequireRole';
import {
  Alert,
  Button,
  Dialog,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { ApiError } from '@/lib/api';
import { EMPLOYEE_ROLE_LABELS } from '@/lib/labels';
import { useCreateEmployee, useDeleteEmployee, useEmployees, useUpdateEmployee } from '@/lib/queries/employees';

type FormState = { open: false } | { open: true; employee: EmployeeDto | null };

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function EmployeeForm({
  state,
  saving,
  error,
  onClose,
  onSubmit,
}: {
  state: FormState;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: { displayName: string; email: string; role: EmployeeRole; password: string }) => void;
}) {
  const employee = state.open ? state.employee : null;
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<EmployeeRole>('STAFF');
  const [password, setPassword] = useState('');

  // Seed the fields once per opened record, so a background refetch never overwrites unsaved edits.
  const recordKey = state.open ? (employee?.id ?? 'new') : null;
  useEffect(() => {
    if (recordKey === null) {
      return;
    }
    setDisplayName(employee?.displayName ?? '');
    setEmail(employee?.email ?? '');
    setRole(employee?.role ?? 'STAFF');
    setPassword('');
  }, [recordKey]);

  const isNew = employee === null;
  return (
    <Dialog open={state.open} onClose={onClose} title={isNew ? 'Nový zaměstnanec' : 'Upravit zaměstnance'}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({ displayName, email, role, password });
        }}
      >
        <Field label="Jméno a příjmení" htmlFor="employee-name">
          <Input id="employee-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
        </Field>
        <Field label="E-mail (přihlašovací)" htmlFor="employee-email">
          <Input
            id="employee-email"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field label="Role" htmlFor="employee-role">
          <Select id="employee-role" value={role} onChange={(e) => setRole(e.target.value as EmployeeRole)}>
            <option value="STAFF">{EMPLOYEE_ROLE_LABELS.STAFF}</option>
            <option value="BAKER">{EMPLOYEE_ROLE_LABELS.BAKER}</option>
          </Select>
        </Field>
        <Field
          label={isNew ? 'Heslo' : 'Nové heslo (nepovinné)'}
          htmlFor="employee-password"
          hint={
            isNew
              ? 'Alespoň 8 znaků. Heslo předejte zaměstnanci osobně.'
              : 'Vyplňte jen při změně hesla, alespoň 8 znaků.'
          }
        >
          <Input
            id="employee-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required={isNew}
            minLength={8}
          />
        </Field>
        {!isNew ? (
          <p className="text-sm text-neutral-600">
            Po změně role, e-mailu nebo hesla se zaměstnanec musí znovu přihlásit.
          </p>
        ) : null}
        {error ? <Alert tone="bad">{error}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Zrušit
          </Button>
          <Button type="submit" loading={saving}>
            {isNew ? 'Přidat zaměstnance' : 'Uložit'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function EmployeesContent() {
  const employees = useEmployees();
  const createEmployee = useCreateEmployee();
  const updateEmployee = useUpdateEmployee();
  const deleteEmployee = useDeleteEmployee();
  const [form, setForm] = useState<FormState>({ open: false });
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const openForm = (employee: EmployeeDto | null) => {
    setFormError(null);
    setNotice(null);
    setForm({ open: true, employee });
  };

  const submit = (values: { displayName: string; email: string; role: EmployeeRole; password: string }) => {
    if (!form.open) {
      return;
    }
    setFormError(null);
    const onError = (error: unknown) => setFormError(errorText(error, 'Uložení se nepodařilo.'));
    if (form.employee === null) {
      createEmployee.mutate(values, {
        onSuccess: (created) => {
          setForm({ open: false });
          setNotice(`Zaměstnanec ${created.displayName} byl přidán.`);
        },
        onError,
      });
      return;
    }
    const target = form.employee;
    updateEmployee.mutate(
      { id: target.id, input: { ...values, password: values.password || undefined } },
      {
        onSuccess: (updated) => {
          setForm({ open: false });
          setNotice(`Změny u zaměstnance ${updated.displayName} byly uloženy.`);
        },
        onError,
      },
    );
  };

  const confirmDelete = () => {
    if (!deleteTarget) {
      return;
    }
    setDeleteError(null);
    deleteEmployee.mutate(deleteTarget.id, {
      onSuccess: () => {
        setNotice(`Zaměstnanec ${deleteTarget.displayName} byl smazán.`);
        setDeleteTarget(null);
      },
      onError: (error) => setDeleteError(errorText(error, 'Smazání se nepodařilo.')),
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Zaměstnanci" actions={<Button onClick={() => openForm(null)}>Přidat zaměstnance</Button>} />
      <p className="text-base text-neutral-700">
        Účty prodavačů a pekařů. Role určuje, co zaměstnanec v aplikaci vidí: prodavač(ka) rezervace a výdej, pekař(ka)
        výrobu, sklad a objednávky.
      </p>
      {notice ? <Alert tone="ok">{notice}</Alert> : null}
      {employees.isLoading ? (
        <Spinner />
      ) : employees.isError ? (
        <Alert tone="bad">Seznam zaměstnanců se nepodařilo načíst.</Alert>
      ) : (employees.data ?? []).length === 0 ? (
        <EmptyState title="Zatím žádní zaměstnanci" />
      ) : (
        <Table>
          <THead>
            <TR>
              <TH>Jméno</TH>
              <TH>E-mail</TH>
              <TH>Role</TH>
              <TH>
                <span className="sr-only">Akce</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {(employees.data ?? []).map((employee) => (
              <TR key={employee.id}>
                <TD>{employee.displayName}</TD>
                <TD>{employee.email}</TD>
                <TD>{EMPLOYEE_ROLE_LABELS[employee.role]}</TD>
                <TD className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => openForm(employee)}
                      aria-label={`Upravit ${employee.displayName}`}
                    >
                      Upravit
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => {
                        setDeleteError(null);
                        setNotice(null);
                        setDeleteTarget(employee);
                      }}
                      aria-label={`Smazat ${employee.displayName}`}
                    >
                      Smazat
                    </Button>
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      <EmployeeForm
        state={form}
        saving={createEmployee.isPending || updateEmployee.isPending}
        error={formError}
        onClose={() => setForm({ open: false })}
        onSubmit={submit}
      />

      <Dialog open={deleteTarget !== null} onClose={() => setDeleteTarget(null)} title="Smazat zaměstnance">
        <div className="space-y-4">
          <p className="text-base">
            Opravdu smazat zaměstnance <strong>{deleteTarget?.displayName}</strong>? Už se nebude moci přihlásit a bude
            odhlášen ze všech zařízení. Jeho jméno zůstane v historii rezervací, objednávek a skladu.
          </p>
          {deleteError ? <Alert tone="bad">{deleteError}</Alert> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Zrušit
            </Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleteEmployee.isPending}>
              Smazat
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export default function EmployeesPage() {
  return (
    <RequireRole roles={['OWNER']}>
      <EmployeesContent />
    </RequireRole>
  );
}
