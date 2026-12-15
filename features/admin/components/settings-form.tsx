"use client";

import { useActionState } from "react";
import {
  saveStoreCommerceSettings,
  type SettingActionState,
} from "@/features/admin/actions/misc";
import type { StoreSettings } from "@/lib/store-settings";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

const fieldClass = "mt-1.5 h-10 border-oak/50 bg-white";

export function StoreSettingsForm({
  settings,
  orderNotificationEmails,
  orderNotificationFallback,
}: {
  settings: StoreSettings;
  /** Addresses saved for new-order emails, comma-separated (may be empty). */
  orderNotificationEmails: string;
  /** Who gets them while the field is empty (the admin accounts). */
  orderNotificationFallback: string;
}) {
  const [state, action, pending] = useActionState<SettingActionState, FormData>(
    saveStoreCommerceSettings,
    {}
  );

  return (
    <form action={action} className="space-y-8">
      {state.error ? (
        <p className="rounded-lg bg-coral/10 px-3 py-2 text-sm text-coral">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="rounded-lg bg-sage/15 px-3 py-2 text-sm text-sage-dark">
          {state.success}
        </p>
      ) : null}

      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-ink">
            Αποστολή & πληρωμές
          </h3>
          <p className="mt-1 text-sm text-ink-muted">
            Εμφανίζονται στο banner, στο καλάθι και στο checkout. Ισχύουν αμέσως
            μετά την αποθήκευση.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="freeShippingThreshold">
              Δωρεάν αποστολή από (€)
            </Label>
            <Input
              id="freeShippingThreshold"
              name="freeShippingThreshold"
              type="number"
              step="0.01"
              min="0"
              required
              defaultValue={settings.freeShippingThreshold}
              className={fieldClass}
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              π.χ. 50 → δωρεάν courier πάνω από €50
            </p>
          </div>
          <div>
            <Label htmlFor="standardShippingFee">Κόστος courier (€)</Label>
            <Input
              id="standardShippingFee"
              name="standardShippingFee"
              type="number"
              step="0.01"
              min="0"
              required
              defaultValue={settings.standardShippingFee}
              className={fieldClass}
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              Χρεώνεται αν δεν φτάσει το όριο δωρεάν
            </p>
          </div>
          <div>
            <Label htmlFor="codFee">Αντικαταβολή (€)</Label>
            <Input
              id="codFee"
              name="codFee"
              type="number"
              step="0.01"
              min="0"
              required
              defaultValue={settings.codFee}
              className={fieldClass}
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              Επιπλέον χρέωση για πληρωμή στην πόρτα
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-oak/25 pt-6">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-ink">
            BOX NOW lockers
          </h3>
          <p className="mt-1 text-sm text-ink-muted">
            Ο πελάτης διαλέγει locker από τον χάρτη του BOX NOW στο checkout.
            Η επιλογή εμφανίζεται μόνο όταν έχει συμπληρωθεί το Partner ID που
            δίνει το BOX NOW με τη σύμβαση συνεργασίας.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Label htmlFor="boxnowPartnerId">BOX NOW Partner ID</Label>
            <Input
              id="boxnowPartnerId"
              name="boxnowPartnerId"
              inputMode="numeric"
              placeholder="π.χ. 1234"
              defaultValue={settings.boxnow.partnerId}
              className={fieldClass}
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              {settings.boxnow.partnerId
                ? "Ενεργό: το BOX NOW εμφανίζεται στο checkout."
                : "Κενό: το BOX NOW δεν εμφανίζεται στο checkout."}
            </p>
          </div>
          <div>
            <Label htmlFor="boxnowFee">Κόστος BOX NOW (€)</Label>
            <Input
              id="boxnowFee"
              name="boxnowFee"
              type="number"
              step="0.01"
              min="0"
              required
              defaultValue={settings.boxnow.fee}
              className={fieldClass}
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              Δωρεάν κι εδώ πάνω από το όριο δωρεάν αποστολής
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-oak/25 pt-6">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-ink">
            Google Analytics
          </h3>
          <p className="mt-1 text-sm text-ink-muted">
            Μετρά επισκέψεις, προϊόντα που βλέπουν, καλάθια και αγορές. Φορτώνει
            μόνο για επισκέπτες που πατούν «Αποδοχή» στα cookies. Το ID το βρίσκεις
            στο Google Analytics: Διαχείριση → Ροές δεδομένων → η ροή του site.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Label htmlFor="gaMeasurementId">Measurement ID</Label>
            <Input
              id="gaMeasurementId"
              name="gaMeasurementId"
              placeholder="G-XXXXXXXXXX"
              autoCapitalize="characters"
              spellCheck={false}
              defaultValue={settings.gaMeasurementId}
              className={fieldClass}
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              {settings.gaMeasurementId
                ? "Ενεργό: το site στέλνει στοιχεία στο Google Analytics."
                : "Κενό: το Google Analytics είναι κλειστό."}
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-oak/25 pt-6">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-ink">
            Κατάστημα παραλαβής
          </h3>
          <p className="mt-1 text-sm text-ink-muted">
            Διεύθυνση που βλέπει ο πελάτης όταν διαλέγει παραλαβή από το
            κατάστημα. Η διεύθυνση και το τηλέφωνο εμφανίζονται και στη σελίδα
            Επικοινωνία.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="pickupName">Όνομα</Label>
            <Input
              id="pickupName"
              name="pickupName"
              required
              defaultValue={settings.pickup.name}
              className={fieldClass}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="pickupLine1">Οδός & αριθμός</Label>
            <Input
              id="pickupLine1"
              name="pickupLine1"
              required
              defaultValue={settings.pickup.line1}
              className={fieldClass}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="pickupLine2">Συμπλήρωμα διεύθυνσης</Label>
            <Input
              id="pickupLine2"
              name="pickupLine2"
              defaultValue={settings.pickup.line2 ?? ""}
              placeholder="Προαιρετικό"
              className={fieldClass}
            />
          </div>
          <div>
            <Label htmlFor="pickupCity">Πόλη</Label>
            <Input
              id="pickupCity"
              name="pickupCity"
              required
              defaultValue={settings.pickup.city}
              className={fieldClass}
            />
          </div>
          <div>
            <Label htmlFor="pickupPostalCode">ΤΚ</Label>
            <Input
              id="pickupPostalCode"
              name="pickupPostalCode"
              required
              defaultValue={settings.pickup.postalCode}
              className={fieldClass}
            />
          </div>
          <div>
            <Label htmlFor="pickupPhone">Τηλέφωνο</Label>
            <Input
              id="pickupPhone"
              name="pickupPhone"
              required
              defaultValue={settings.pickup.phone}
              className={fieldClass}
            />
          </div>
          <div>
            <Label htmlFor="pickupCountry">Χώρα</Label>
            <Input
              id="pickupCountry"
              name="pickupCountry"
              required
              defaultValue={settings.pickup.country}
              className={fieldClass}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-oak/25 pt-6">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-ink">
            Στοιχεία επιχείρησης
          </h3>
          <p className="mt-1 text-sm text-ink-muted">
            Εμφανίζονται στη σελίδα Επικοινωνία. Όσα αφήσεις κενά δεν
            εμφανίζονται.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="businessEmail">Email επικοινωνίας</Label>
            <Input
              id="businessEmail"
              name="businessEmail"
              type="email"
              defaultValue={settings.business.email}
              placeholder="π.χ. info@soyoung.gr"
              className={fieldClass}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="businessLegalName">Επωνυμία</Label>
            <Input
              id="businessLegalName"
              name="businessLegalName"
              defaultValue={settings.business.legalName}
              placeholder="π.χ. Παπαδοπούλου Μαρία"
              className={fieldClass}
            />
          </div>
          <div>
            <Label htmlFor="businessVatNumber">ΑΦΜ</Label>
            <Input
              id="businessVatNumber"
              name="businessVatNumber"
              inputMode="numeric"
              defaultValue={settings.business.vatNumber}
              className={fieldClass}
            />
          </div>
          <div>
            <Label htmlFor="businessTaxOffice">ΔΟΥ</Label>
            <Input
              id="businessTaxOffice"
              name="businessTaxOffice"
              defaultValue={settings.business.taxOffice}
              placeholder="π.χ. Κοζάνης"
              className={fieldClass}
            />
          </div>
          <div>
            <Label htmlFor="businessGemi">Αρ. ΓΕΜΗ</Label>
            <Input
              id="businessGemi"
              name="businessGemi"
              inputMode="numeric"
              defaultValue={settings.business.gemi}
              placeholder="Προαιρετικό"
              className={fieldClass}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-oak/25 pt-6">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-ink">
            Ειδοποιήσεις παραγγελιών
          </h3>
          <p className="mt-1 text-sm text-ink-muted">
            Σε κάθε νέα παραγγελία στέλνεται email με τα στοιχεία της και
            σύνδεσμο στο admin (για κάρτα, μόλις πληρωθεί).
          </p>
        </div>
        <div>
          <Label htmlFor="orderNotificationEmails">
            Email για νέες παραγγελίες
          </Label>
          <Input
            id="orderNotificationEmails"
            name="orderNotificationEmails"
            defaultValue={orderNotificationEmails}
            placeholder="π.χ. orders@soyoung.gr, owner@gmail.com"
            className={fieldClass}
          />
          <p className="mt-1.5 text-xs text-ink-muted">
            Έως 5, χωρισμένα με κόμμα.{" "}
            {orderNotificationEmails
              ? null
              : orderNotificationFallback
                ? `Όσο είναι κενό, πηγαίνουν στους λογαριασμούς admin: ${orderNotificationFallback}.`
                : "Όσο είναι κενό, δεν στέλνεται ειδοποίηση."}
          </p>
        </div>
      </section>

      <div className="border-t border-oak/25 pt-4">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Αποθήκευση…" : "Αποθήκευση ρυθμίσεων"}
        </Button>
      </div>
    </form>
  );
}
