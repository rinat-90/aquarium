import { Link } from 'react-router';
import { ContactLink, LegalPage, PacksNotOnSale } from './LegalPage';

// A draft until a lawyer has read it. Every statement describes what the code does,
// so change this page together with what is stored, sent or shown to others.
export function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="December 24, 2026">
      <p>
        Drawarium is a family aquarium, and many of the fish in it are drawn by children. We keep
        only what the aquarium needs to work. There are no ads and no visitor tracking, and we do
        not sell anyone&apos;s data.
      </p>

      <h2>What we keep</h2>
      <ul>
        <li>
          <strong>Your account:</strong> your name, email address and password. The password is
          stored scrambled, so we cannot read it. If you sign in with Google or Apple, there is no
          password: they tell us your name, your email address and the number of your account there,
          and we keep those. Apple lets you hide your name and email address from us. We also keep a
          key from Apple that we use only to end the sign-in when you delete your account. We
          don&apos;t keep your Google photo and cannot see anything else at either.
        </li>
        <li>
          <strong>Your aquariums:</strong> their names and decorations, and when you last used them.
        </li>
        <li>
          <strong>Your fish:</strong> the drawings, their names, colors and sizes, and who drew them
          if you fill that in. The TV shows that name when it introduces a new fish. It is optional,
          and a nickname works just as well as a child&apos;s real name. A fish that leaves its
          aquarium stays in your album until you delete it there.
        </li>
        <li>
          <strong>Your sign-ins and TVs:</strong> the internet address and browser of each device
          you sign in on, and which TVs show your aquarium.
        </li>
      </ul>

      <h2>Photos of paper drawings</h2>
      <p>
        The photo is processed on your own device. Only the fish cut out of it is sent to us. The
        photo itself is not.
      </p>

      <h2>Drawing without an account</h2>
      <p>
        A fish made on our home page or from a coloring page, drawn or photographed, stays in your
        browser until you create an account. If you sign up with an email address, we keep a copy of
        the fish, so that it is there when you confirm your email on another device. The copy is
        deleted when the fish moves into your aquarium or you turn it away. If you never confirm
        your email, we delete it after about a week, and otherwise after about a month.
      </p>

      <h2>Guests</h2>
      <p>
        When you let guests in, anyone with the code on your TV can see that aquarium with its fish
        and their names, feed the fish and add their own. You can turn guests off at any time, and
        the code stops working.
      </p>
      <p>
        Guests don&apos;t need to give us an email address. We keep the fish they draw, its name
        and, if they fill it in, who drew it. All of it is part of your aquarium and your album, and
        you can delete it like any other fish. Other guests don&apos;t see who drew a fish on their
        phones, but the TV shows it to everyone in the room.
      </p>

      <h2>Sharing a fish</h2>
      <p>
        A fish is private until you create a link for it. Then anyone with the link can see that
        fish, its name and a picture of it. They don&apos;t see who drew it, your name or your
        aquarium, and we ask search engines not to list the page. You can stop sharing at any time,
        and the link stops working. A messenger or a person you sent it to may keep the picture.
        Videos are made on your own device and are not sent to us.
      </p>

      <h2>Buying a pack</h2>
      <PacksNotOnSale />
      <p>
        A pack is paid for on a page of Stripe, a payment company. Your card number goes to Stripe
        and never reaches us. We tell Stripe which pack you chose, its price and the number of your
        Drawarium account, but not your name, your email address or anything about your fish.
      </p>
      <p>
        Stripe asks for what it needs to take the payment, work out the tax and send the receipt,
        such as your name, email address, billing address and card. It handles these under{' '}
        <a href="https://stripe.com/privacy">its own privacy policy</a>. In our account at Stripe we
        can see the payment with those details, but only the last digits of the card.
      </p>
      <p>
        In Drawarium we keep which pack you bought, when, what you paid, the number of the payment
        and whether it was refunded.
      </p>

      <h2>What we can see</h2>
      <p>
        The person who runs Drawarium can see a list of the accounts: the name and email address,
        how you sign in, when the account was created and last used, and how many aquariums and fish
        it has. If you buy a pack, they can see that payment and refund it. They can also see the
        fish that you share with a link. They open your other fish and drawings only when there is a
        reason, such as when you ask for help or someone reports a problem. If something breaks our{' '}
        <Link to="/terms">Terms</Link>, they can remove a fish, stop a shared link, or block or
        delete the account.
      </p>

      <h2>Feedback</h2>
      <p>
        What you write on our feedback page comes to us as an email, with the kind of browser and
        device you use. We don&apos;t add your name or account to it. If you leave an email address,
        we use it only to answer you.
      </p>

      <h2>Children</h2>
      <p>
        Accounts are for adults. Children can draw and play on a parent&apos;s or guardian&apos;s
        account. If you think a child has created an account, write to us and we will delete it.
      </p>

      <h2>In your browser</h2>
      <p>
        We use a cookie to keep you signed in. The browser also remembers a few settings, such as
        the picture quality your screen can handle, the connection of a paired TV and the names of
        the last people who drew a fish on this device. An unfinished drawing waits there too, so
        you can finish it later. None of this follows you to other sites.
      </p>

      <h2>Counting visits</h2>
      <p>
        We count how many visits each part of the site gets in a day, such as the coloring pages or
        shared fish, and how many of them lead to a fish or an account. We also count how often
        coloring pages are printed and fish are shared. We keep only these daily totals. They
        don&apos;t say who visited, from where or with what device, and nothing is stored in your
        browser for them, so we cannot tell whether two visits were the same person.
      </p>

      <h2>When something breaks</h2>
      <p>
        The app sends us a short error report with the kind of browser and the page it happened on.
        Names, emails and drawings are removed from it. Our servers also log requests with internet
        addresses, to find faults and stop abuse. Those logs are kept for a limited time and then
        deleted.
      </p>

      <h2>Who helps us run Drawarium</h2>
      <ul>
        <li>
          <strong>Railway</strong> hosts the site, the database and the drawings, on servers in the
          Netherlands.
        </li>
        <li>
          <strong>Resend</strong> delivers our emails, such as the one that confirms your address.
          It receives your name and email address, the pack if you buy one, and what you write on
          the feedback page.
        </li>
        <li>
          <strong>Stripe</strong> takes the payment when you buy a pack, as described above.
        </li>
      </ul>
      <p>
        All three are US companies, and Stripe also has companies in other countries. If you choose
        to sign in with Google or Apple, that company learns that you use Drawarium. We share data
        with no one else, unless the law requires us to.
      </p>

      <h2>Deleting your data</h2>
      <p>
        You can delete a fish for good in the album at any time. Its drawing is deleted with it.
        Deleting an aquarium keeps its fish in the album.
      </p>
      <p>
        To delete your whole account, open your profile and choose “Delete account”. Your aquariums,
        fish, drawings, shared links, sign-ins and TVs are deleted at once and cannot be brought
        back. Your packs and our record of what you paid are deleted too, but Stripe keeps its own
        record of a payment. Backups keep deleted data for up to four more weeks. For a copy of your
        data, write to <ContactLink /> from the address you signed up with.
      </p>

      <h2>Changes and questions</h2>
      <p>
        If we change how we handle your data, we will update this page first. Questions are welcome
        at <ContactLink />.
      </p>
    </LegalPage>
  );
}
