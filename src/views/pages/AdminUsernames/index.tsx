import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { styled } from '@linaria/react';
import { chatRequest } from 'core/api/chatSession';
import useSelectAuthUser from 'core/hooks/useSelectAuthUser';
import canManageUsernames from 'core/utils/canManageUsernames';

const reservationPath = '/admin/usernames';

type Reservation = {
  id: number;
  username: string;
  assigned_to: { id: number; username: string } | null;
};

type ReserveResult = {
  reserved: Reservation[];
  skipped: { username: string; reason: string }[];
};

function errorMessage(error: unknown, fallback: string) {
  if (isAxiosError(error)) {
    if (error.response?.status === 403) return 'Admin access required.';
    if (typeof error.response?.data?.error === 'string') return error.response.data.error;
  }
  return fallback;
}

function UsernameReservations() {
  const [entries, setEntries] = useState<Reservation[]>([]);
  const [usernames, setUsernames] = useState('');
  const [assignTo, setAssignTo] = useState('');
  const [assignment, setAssignment] = useState<{ username: string; assignee: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [pending, setPending] = useState<'reserve' | 'assign' | 'release' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    chatRequest(reservationPath, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setEntries(data.usernames);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(error, 'Failed to load reservations.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [loadAttempt]);

  async function submit(event: FormEvent<HTMLFormElement>, selected?: NonNullable<typeof assignment>) {
    event.preventDefault();
    const assignee = (selected?.assignee ?? assignTo).trim();
    if (pending || (selected ? !assignee : !usernames.trim())) return;
    setPending(selected ? 'assign' : 'reserve');
    setError('');
    setNotice('');
    try {
      const { data }: { data: ReserveResult } = await chatRequest(reservationPath, {
        method: 'post',
        data: { usernames: selected ? [selected.username] : usernames, assign_to: assignee || undefined },
      });
      if (data.reserved.length) {
        setEntries((current) => {
          const byName = new Map(current.map((entry) => [entry.username, entry]));
          data.reserved.forEach((entry) => byName.set(entry.username, entry));
          return Array.from(byName.values()).sort((a, b) => a.username.localeCompare(b.username));
        });
        if (selected) setAssignment(null);
        else setUsernames('');
      }
      const summary = selected
        ? data.reserved.length ? `Assigned @${selected.username} to @${assignee}.` : 'No assignment made.'
        : `Reserved ${data.reserved.length}.`;
      const skipped = data.skipped.map(({ username, reason }) => `${username || 'Empty name'} (${reason})`);
      setNotice([summary, ...skipped].join(' '));
    } catch (error: unknown) {
      setError(errorMessage(error, selected ? 'Assignment failed.' : 'Reservation failed.'));
    } finally {
      setPending(null);
    }
  }

  async function handleRelease(username: string) {
    if (pending || !window.confirm(`Release @${username}? It becomes available to everyone.`)) return;
    setPending('release');
    setError('');
    setNotice('');
    try {
      await chatRequest(`${reservationPath}/${encodeURIComponent(username)}`, { method: 'delete' });
      setEntries(prev => prev.filter(entry => entry.username !== username));
      if (assignment?.username === username) setAssignment(null);
      setNotice(`Released @${username}.`);
    } catch (error: unknown) {
      setError(errorMessage(error, 'Release failed.'));
    } finally {
      setPending(null);
    }
  }

  return (
    <Wrapper>
      <Title>Reserved usernames</Title>
      <Hint>Hold names for future users or assign them to an existing account. Once assigned, only that user can claim the name in their profile.</Hint>
      <Form aria-label="Reserve usernames" onSubmit={(event) => void submit(event)}>
        <Field>
          <Label>Usernames to reserve</Label>
          <TextInput
            value={usernames}
            onChange={(e) => setUsernames(e.target.value)}
            placeholder={'neo, trinity\nmorpheus'}
            rows={3}
            disabled={pending !== null}
          />
        </Field>
        <Field>
          <Label>Assign to an existing user (optional)</Label>
          <TextInputSmall
            value={assignTo}
            onChange={(e) => setAssignTo(e.target.value)}
            placeholder="Existing username"
            aria-describedby="reserve-assignee-help"
            disabled={pending !== null}
          />
        </Field>
        <FieldHint id="reserve-assignee-help">Leave blank if the user hasn’t signed up yet.</FieldHint>
        <ReserveBtn type="submit" disabled={loading || pending !== null || !usernames.trim()}>
          {pending === 'reserve' ? 'Reserving…' : 'Reserve'}
        </ReserveBtn>
      </Form>
      {notice && <Notice role="status">{notice}</Notice>}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {loading && <Message role="status">Loading…</Message>}
      {loadError && (
        <LoadFeedback>
          <ErrorText role="alert">{loadError}</ErrorText>
          <SecondaryBtn type="button" disabled={pending !== null} onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Retry</SecondaryBtn>
        </LoadFeedback>
      )}
      {!loading && entries.length === 0 && !loadError && (
        <Message>No reservations yet.</Message>
      )}
      <List>
        {entries.map((entry) => (
          <ReservationCard key={entry.id}>
            <Row>
              <Name>@{entry.username}</Name>
              <Assignee>
                {entry.assigned_to ? (
                  <UserLink to={`/${encodeURIComponent(entry.assigned_to.username)}`}>@{entry.assigned_to.username}</UserLink>
                ) : 'Unassigned'}
              </Assignee>
              {!entry.assigned_to && (
                <SecondaryBtn
                  type="button"
                  aria-label={`Assign @${entry.username}`}
                  aria-expanded={assignment?.username === entry.username}
                  disabled={pending !== null}
                  onClick={() => setAssignment({ username: entry.username, assignee: '' })}
                >
                  Assign
                </SecondaryBtn>
              )}
              <ReleaseBtn type="button" aria-label={`Release @${entry.username}`} disabled={pending !== null} onClick={() => void handleRelease(entry.username)}>
                Release
              </ReleaseBtn>
            </Row>
            {!entry.assigned_to && assignment?.username === entry.username && (
              <AssignmentForm aria-label={`Assign @${entry.username}`} onSubmit={(event) => void submit(event, assignment)}>
                <Field>
                  <Label>Assign @{entry.username} to</Label>
                  <TextInputSmall
                    autoFocus
                    value={assignment.assignee}
                    placeholder="Existing username"
                    disabled={pending !== null}
                    onChange={(event) => setAssignment({ username: entry.username, assignee: event.target.value })}
                  />
                </Field>
                <Row>
                  <ReserveBtn type="submit" disabled={pending !== null || !assignment.assignee.trim()}>
                    {pending === 'assign' ? 'Assigning…' : 'Confirm assignment'}
                  </ReserveBtn>
                  <SecondaryBtn type="button" disabled={pending !== null} onClick={() => setAssignment(null)}>Cancel</SecondaryBtn>
                </Row>
              </AssignmentForm>
            )}
          </ReservationCard>
        ))}
      </List>
    </Wrapper>
  );
}

export default function AdminUsernames() {
  const { authUser, isSignedIn } = useSelectAuthUser();
  if (!isSignedIn) return <Wrapper><Message>Log in to open the admin panel.</Message></Wrapper>;
  if (!authUser) return <Wrapper><Message role="status">Checking admin access…</Message></Wrapper>;
  if (!canManageUsernames(authUser)) return <Wrapper><Message role="alert">Admin access required.</Message></Wrapper>;
  return <UsernameReservations key={authUser.id ?? authUser.user?.id ?? authUser.username} />;
}

const Wrapper = styled.div`
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
  padding: 24px 20px 80px;
`;

const Title = styled.h2`
  margin: 0 0 6px;
  color: white;
`;

const Hint = styled.p`
  color: #888;
  font-size: 0.85rem;
  line-height: 1.5;
  margin: 0 0 16px;
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #1a1a1a;
  border: 1px solid #333;
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 12px;
`;

const Field = styled.label`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Label = styled.span`
  color: #bbb;
  font-size: 0.8rem;
  font-weight: 600;
`;

const FieldHint = styled.p`
  margin: -6px 0 0;
  color: #999;
  font-size: 0.8rem;
`;

const TextInput = styled.textarea`
  background: #111;
  color: white;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 0.95rem;
  font-family: inherit;
  resize: vertical;
  &:focus { outline: none; border-color: #0084ff; }
`;

const TextInputSmall = styled.input`
  background: #111;
  color: white;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 0.95rem;
  font-family: inherit;
  &:focus { outline: none; border-color: #0084ff; }
`;

const ReserveBtn = styled.button`
  background-color: #0084ff;
  color: white;
  border: none;
  padding: 10px;
  border-radius: 8px;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  &:disabled { opacity: 0.4; cursor: default; }
  &:hover:not(:disabled) { background-color: #0073e6; }
`;

const Notice = styled.div`
  color: #4db6ac;
  font-size: 0.85rem;
  margin-bottom: 8px;
`;

const ErrorText = styled.div`
  color: #ff5252;
  font-size: 0.85rem;
  margin-bottom: 8px;
`;

const Message = styled.p`
  text-align: center;
  padding: 30px 20px;
  color: #888;
`;

const LoadFeedback = styled.div`
  display: flex;
  align-items: baseline;
  gap: 10px;
`;

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const ReservationCard = styled.div`
  background: #1a1a1a;
  border: 1px solid #333;
  border-radius: 10px;
  padding: 10px 14px;
`;

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
`;

const AssignmentForm = styled.form`
  display: grid;
  gap: 10px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #333;
`;

const Name = styled.span`
  color: white;
  font-weight: 700;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Assignee = styled.span`
  flex: 1;
  color: #888;
  font-size: 0.85rem;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const UserLink = styled(Link)`
  color: #4db6ac;
  text-decoration: none;
  &:hover { text-decoration: underline; }
`;

const SecondaryBtn = styled.button`
  background: none;
  border: 1px solid #555;
  color: #bbb;
  font-size: 0.8rem;
  padding: 6px 12px;
  border-radius: 16px;
  cursor: pointer;
  flex-shrink: 0;
  &:disabled { opacity: 0.4; cursor: default; }
  &:hover:not(:disabled) { border-color: #888; }
`;

const ReleaseBtn = styled(SecondaryBtn)`
  color: #ff8a80;
  &:hover:not(:disabled) { border-color: #ff5252; }
`;
