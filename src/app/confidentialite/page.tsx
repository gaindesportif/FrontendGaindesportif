import type { Metadata } from 'next';
import Link from 'next/link';
import { contactDetails } from '@/lib/contact';
export const metadata: Metadata = { title: 'Vos informations et votre confidentialité' };
export default function Privacy() {
  return (
    <section className="legal-page section">
      <span className="eyebrow">Confidentialité / Version de préproduction</span>
      <h1>
        Vos informations
        <br />
        restent vos informations.
      </h1>
      <p className="legal-note">
        Cette première version sert à valider le nouveau site. Les coordonnées juridiques de
        l’entreprise, la durée définitive de conservation et les conditions commerciales doivent
        être validées avant l’ouverture publique.
      </p>
      <h2>Le formulaire de contact</h2>
      <p>
        Gaindé Sportif reçoit votre nom, votre adresse email, votre téléphone, le sujet et le
        contenu du message, avec votre accord. Ces informations servent à traiter votre demande et à
        vous recontacter. Elles sont enregistrées dans la base PostgreSQL du serveur de Gaindé
        Sportif. La demande est transmise par e-mail à l’équipe commerciale pour qu’elle puisse vous
        répondre. Des sauvegardes privées et chiffrées au repos sont conservées chez Backblaze B2,
        dans sa région États-Unis Est. Le cadre de ces traitements et de ces hébergements doit être
        validé par l’entreprise avant lancement.
      </p>
      <h2>Votre compte et vos favoris</h2>
      <p>
        Le compte utilise votre nom, votre adresse e-mail et un mot de passe. Votre téléphone, votre
        région et votre localité permettent à l’équipe Boutique de vous joindre et de convenir d’une
        livraison. Le site conserve une empreinte sécurisée du mot de passe et un cookie de session
        valable jusqu’à 30 jours. Vos favoris suivent votre compte. Vous pouvez modifier vos
        coordonnées, gérer vos favoris et supprimer votre compte depuis votre espace.
      </p>
      <h2>Commandes et e-mails</h2>
      <p>
        Les demandes préparées depuis la Boutique associent vos coordonnées aux articles, aux
        options et au mode de remise choisi. Vous choisissez d’envoyer le message dans WhatsApp.
        L’équipe renseigne ensuite les étapes de la commande dans votre espace. Le service de
        messagerie transactionnelle Brevo envoie la confirmation à votre adresse vérifiée. La fiche
        partagée avec le fournisseur contient les détails de l’article et du flocage nécessaires à
        sa réalisation.
      </p>
      <h2>Historique et avis</h2>
      <p>
        Votre compte peut conserver les 30 dernières fiches consultées. Vous pouvez effacer cet
        historique ou désactiver l’enregistrement. Une fois l’article reçu, vous pouvez publier ou
        modifier votre note et votre commentaire sur sa fiche publique.
      </p>
      <p>
        La suppression du compte retire les sessions, favoris, historiques et avis associés de la
        base active. Une copie peut subsister temporairement dans les sauvegardes privées. Les
        messages envoyés directement dans WhatsApp relèvent d’un traitement distinct.
      </p>
      <h2>Installation et mode hors connexion</h2>
      <p>
        Le site peut conserver quelques ressources publiques pour proposer une page de repli sans
        connexion. Les formulaires, réponses de l’API et données privées ne sont pas mis en cache.
        Aucun message n’est envoyé hors ligne.
      </p>
      <h2>Vos demandes</h2>
      <p>
        Pour demander l’accès, la correction ou la suppression des informations transmises,
        contactez Gaindé Sportif au <a href={contactDetails.phoneHref}>{contactDetails.phone}</a> ou
        via <Link href="/contact">le formulaire de contact</Link>. Le responsable de l’entreprise
        doit confirmer les modalités et la durée de conservation avant publication.
      </p>
      <p className="small muted">
        Mise à jour : 15 décembre 2026. Aucun outil publicitaire ni mesure d’audience tiers ajouté à
        cette version.
      </p>
    </section>
  );
}
