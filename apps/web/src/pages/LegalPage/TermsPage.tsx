import { Link } from 'react-router';
import { ContactLink, LegalPage, PacksNotOnSale } from './LegalPage';

// A draft until a lawyer has read it.
export function TermsPage() {
  return (
    <LegalPage title="Terms" updated="December 24, 2026">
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

      <h2>Packs</h2>
      <PacksNotOnSale />
      <p>
        A pack adds themes, animals or decorations to your account. Before you pay, you see
        everything that is in it. Only adults can buy, so we ask for your password or a new Google
        sign-in every time.
      </p>
      <p>
        <strong>Price:</strong> you pay once, and there is no subscription. Prices are in US dollars
        and include tax. The payment page may offer to charge you in your own currency.
      </p>
      <p>
        <strong>Payment:</strong> Stripe, a payment company, sells the pack for us through its
        service Link and sends the receipt. The payment page and the receipt say “Sold through
        Link”, and your card statement shows LINK.COM.{' '}
        <a href="https://link.com/terms">Link&apos;s terms</a> apply to the payment as well. For
        help with a pack, write to us.
      </p>
      <p>
        <strong>What you get:</strong> the pack is in your account as soon as the payment arrives,
        usually right away. You can use it in all your aquariums and on all your TVs, for as long as
        you have your account and Drawarium is running. It is for your family&apos;s own use, and
        you can&apos;t resell it or pass it on to another account.
      </p>

      <h2>Giving a pack back</h2>
      <p>
        You have 14 days from the day you pay to change your mind, and you don&apos;t need a reason.
        Open your profile and choose “Give back” next to the pack, or write to <ContactLink />. You
        get all of your money back, the way you paid, usually within a few days.
      </p>
      <p>
        The pack then leaves your account. Aquariums with a theme from it change to Sunken Ship, and
        the animals and decorations that are already in them stay. If you delete your account, you
        lose your packs without a refund, so give a pack back first if you want the money.
      </p>
      <p>
        If something in a pack doesn&apos;t work, write to us, also after the 14 days. The rights
        that the law gives you when you buy something stay the same.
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
