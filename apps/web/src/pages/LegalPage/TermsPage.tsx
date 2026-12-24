import { Link } from 'react-router';
import { ContactLink, LegalPage } from './LegalPage';

// A draft until a lawyer has read it. Change its Russian version together with it.
export function TermsPage() {
  return (
    <LegalPage title="Terms" updated="2026-12-24">
      <p>These are the rules for using Drawarium. By using it, you agree to them.</p>

      <h2>Your account</h2>
      <p>
        You need to be an adult to create an account. Children are welcome to draw and play on it
        with you. Keep your sign-in to yourself, and tell us if someone else gets into your account.
      </p>

      <h2>Your drawings are yours</h2>
      <p>
        You keep all rights to what you and your family draw. You allow us to store the drawings and
        show them where you ask us to: in your aquarium, on your TVs, to the guests you let in and
        to people with a link you create. We don&apos;t use them for anything else.
      </p>

      <h2>Be kind</h2>
      <p>
        Don&apos;t add drawings or names that are illegal, hateful or not suitable for children.
        Don&apos;t try to get into other people&apos;s aquariums, overload the service or break it.
        We can remove such content and close accounts that do this.
      </p>

      <h2>Guests</h2>
      <p>
        You decide who gets the guest code. You are responsible for what is shown in your aquarium,
        and you can delete a guest&apos;s fish or turn guests off at any time.
      </p>

      <h2>Drawarium is still being tested</h2>
      <p>
        Things can change, stop working or get lost, so keep the paper drawings you care about. We
        provide Drawarium as it is, without a guarantee that it always works. As far as the law
        allows, we are not liable for losses that come from using it. Nothing here limits rights
        that the law gives you as a consumer.
      </p>

      <h2>Leaving</h2>
      <p>
        You can stop using Drawarium at any time. You can delete your account in your profile. The{' '}
        <Link to="/privacy">Privacy</Link> page says what happens to your data.
      </p>

      <h2>Changes and questions</h2>
      <p>
        If we change these terms, we will update this page. If you have a question, write to{' '}
        <ContactLink />.
      </p>
    </LegalPage>
  );
}
