import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { apiFetch } from '../../lib/api-client';
import { ContactLink, LegalPage } from '../LegalPage/LegalPage';
import './FeedbackPage.css';

const REACHED_TV = [
  ['alone', 'By ourselves'],
  ['helped', 'With help'],
  ['no', 'No'],
] as const;
const AGAIN = [
  ['yes', 'Yes'],
  ['no', 'No'],
] as const;

type ChoiceProps<Value extends string> = {
  question: string;
  options: readonly (readonly [Value, string])[];
  value: Value | undefined;
  onChange: (value: Value | undefined) => void;
};

/** One tap answers it, and a second tap takes the answer back. */
function Choice<Value extends string>({ question, options, value, onChange }: ChoiceProps<Value>) {
  return (
    <fieldset className="feedback__choice">
      <legend className="ui-label">{question}</legend>
      <div className="ui-segments">
        {options.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(value === id ? undefined : id)}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Open to everyone: a family that got stuck may not have an account yet. */
export function FeedbackPage() {
  const [message, setMessage] = useState('');
  const [reachedTv, setReachedTv] = useState<(typeof REACHED_TV)[number][0]>();
  const [again, setAgain] = useState<(typeof AGAIN)[number][0]>();
  const [email, setEmail] = useState('');
  const [extra, setExtra] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'failed' | 'sent'>('writing');

  const empty = !message.trim() && !reachedTv && !again;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (empty || state === 'sending') return;
    setState('sending');
    try {
      await apiFetch('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({
          message,
          reachedTv,
          again,
          email: email.trim() || undefined,
          extra: extra || undefined,
        }),
      });
      setState('sent');
    } catch {
      setState('failed');
    }
  }

  if (state === 'sent') {
    return (
      <LegalPage title="Thank you">
        <p className="feedback__lead" role="status">
          Your feedback is on its way to us.
        </p>
        <Link className="ui-button ui-button--primary" to="/">
          Back to Drawarium
        </Link>
      </LegalPage>
    );
  }

  return (
    <LegalPage title="Feedback">
      <p className="feedback__lead">
        For parents and teachers. Fill in as much or as little as you like.
      </p>
      <form className="feedback" onSubmit={(event) => void send(event)}>
        <div>
          <label className="ui-label" htmlFor="feedback-message">
            What worked, and where did you get stuck?
          </label>
          <textarea
            id="feedback-message"
            className="ui-input feedback__message"
            rows={5}
            maxLength={2000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            aria-describedby="feedback-names"
          />
          <p id="feedback-names" className="feedback__hint">
            Please leave out children&apos;s names.
          </p>
        </div>
        <Choice
          question="Did you get a paper drawing onto the TV?"
          options={REACHED_TV}
          value={reachedTv}
          onChange={setReachedTv}
        />
        <Choice
          question="Did the kids want to do it again?"
          options={AGAIN}
          value={again}
          onChange={setAgain}
        />
        <div>
          <label className="ui-label" htmlFor="feedback-email">
            Your email, if you&apos;d like an answer
          </label>
          <input
            id="feedback-email"
            className="ui-input"
            type="email"
            autoComplete="email"
            maxLength={200}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        {/* A trap for programs that fill in every field. */}
        <input
          className="ui-visually-hidden"
          name="extra"
          tabIndex={-1}
          aria-hidden="true"
          autoComplete="off"
          value={extra}
          onChange={(event) => setExtra(event.target.value)}
        />
        {state === 'failed' && (
          <p className="ui-error" role="alert">
            That didn&apos;t send. Your answers are still here. Try again, or write to{' '}
            <ContactLink />.
          </p>
        )}
        <Button type="submit" className="feedback__send" disabled={empty || state === 'sending'}>
          {state === 'sending' ? 'Sending…' : 'Send'}
        </Button>
      </form>
    </LegalPage>
  );
}
