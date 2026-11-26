import React, { useState } from 'react';
import { ResilientImage } from '../components/ResilientImage';
import { usePnc } from '../context/PncContext';
import type { VehicleRecord } from '../types/pnc';

export const VerificationsDisparusView: React.FC = () => {
  const {
    missingPersons,
    vehicles,
    createMissingPerson,
    markMissingPersonFound,
    createVehicleRecord,
  } = usePnc();

  const [mpName, setMpName] = useState('');
  const [mpCommune, setMpCommune] = useState('');
  const [mpSince, setMpSince] = useState('');
  const [vehPlate, setVehPlate] = useState('');
  const [vehModel, setVehModel] = useState('');
  const [vehStatus, setVehStatus] = useState<VehicleRecord['status']>('Signalé volé');

  const handleCreateMissing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mpName.trim() || !mpCommune.trim() || !mpSince.trim()) return;
    await createMissingPerson(mpName.trim(), mpCommune.trim(), mpSince.trim());
    setMpName('');
    setMpCommune('');
    setMpSince('');
  };

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehPlate.trim() || !vehModel.trim()) return;
    await createVehicleRecord(vehPlate.trim(), vehModel.trim(), vehStatus);
    setVehPlate('');
    setVehModel('');
  };

  const vehicleBadgeClass = (status: string) => {
    if (status === 'Signalé volé') return 'bg-sos-container text-on-sos-container';
    if (status === 'En règle') return 'bg-success-container text-on-success-container';
    return 'bg-warning-container text-on-warning-container';
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Vérifications &amp; Personnes disparues
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Registre Firestore des véhicules signalés volés et des avis de recherche officiels
          </p>
        </div>
      </header>

      <main className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Missing Persons */}
        <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <h2 className="font-headline text-title-md text-light-on-surface">
            Avis de personnes disparues ({missingPersons.length})
          </h2>

          <form
            onSubmit={(e) => void handleCreateMissing(e)}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-light-surface-container-low p-3 rounded-md border border-light-outline-variant"
          >
            <input
              type="text"
              required
              value={mpName}
              onChange={(e) => setMpName(e.target.value)}
              placeholder="Nom complet"
              className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
            />
            <input
              type="text"
              required
              value={mpCommune}
              onChange={(e) => setMpCommune(e.target.value)}
              placeholder="Commune / Ville"
              className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
            />
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={mpSince}
                onChange={(e) => setMpSince(e.target.value)}
                placeholder="Date (ex. 20/11)"
                className="flex-1 min-w-0 min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm shrink-0"
              >
                Ajouter
              </button>
            </div>
          </form>

          {missingPersons.length === 0 ? (
            <p className="py-6 text-center font-body text-body-sm text-light-on-surface-variant border border-dashed border-light-outline-variant rounded-md">
              Aucun avis de recherche enregistré dans Firestore.
            </p>
          ) : (
            missingPersons.map((person) => (
              <article
                key={person.id}
                className="border border-light-outline-variant rounded-md p-4 flex items-start gap-4"
              >
                <ResilientImage
                  src={person.photoUrl}
                  alt={person.name}
                  fallbackText={person.name
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)}
                  className="w-16 h-20 rounded-sm object-cover shrink-0"
                />
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-headline text-title-sm text-light-on-surface">
                      {person.name}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${
                        person.found
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-sos-container text-on-sos-container'
                      }`}
                    >
                      {person.found ? 'Retrouvé(e)' : 'Recherche active'}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Disparu(e) depuis : {person.since} — {person.commune}
                  </p>
                  {!person.found && (
                    <div className="pt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void markMissingPersonFound(person.id)}
                        className="px-3 py-1.5 rounded-md bg-success-container text-on-success-container font-label text-label-sm hover:bg-success hover:text-on-success transition-colors"
                      >
                        Marquer retrouvé(e)
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))
          )}
        </section>

        {/* Right: Stolen Vehicle Registry */}
        <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-5 flex flex-col gap-4">
          <h2 className="font-headline text-title-md text-light-on-surface">
            Registre des véhicules &amp; contrôles ({vehicles.length})
          </h2>

          <form
            onSubmit={(e) => void handleCreateVehicle(e)}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-light-surface-container-low p-3 rounded-md border border-light-outline-variant"
          >
            <input
              type="text"
              required
              value={vehPlate}
              onChange={(e) => setVehPlate(e.target.value)}
              placeholder="Plaque"
              className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-mono text-body-sm"
            />
            <input
              type="text"
              required
              value={vehModel}
              onChange={(e) => setVehModel(e.target.value)}
              placeholder="Modèle / Couleur"
              className="min-h-9 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
            />
            <div className="flex gap-2">
              <select
                value={vehStatus}
                onChange={(e) => setVehStatus(e.target.value as VehicleRecord['status'])}
                className="flex-1 min-w-0 min-h-9 px-2 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
              >
                <option value="Signalé volé">Signalé volé</option>
                <option value="Contrôle requis">Contrôle requis</option>
                <option value="En règle">En règle</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-label-sm shrink-0"
              >
                Ajouter
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">
                    Plaque
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">
                    Modèle
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-md text-light-on-surface-variant">
                    Statut
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {vehicles.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3 py-6 text-center font-body text-body-sm text-light-on-surface-variant"
                    >
                      Aucun véhicule enregistré dans Firestore.
                    </td>
                  </tr>
                ) : (
                  vehicles.map((v) => (
                    <tr key={v.id || v.plate}>
                      <td className="px-3 py-3 font-mono text-mono-md text-light-on-surface tabular-nums">
                        {v.plate}
                      </td>
                      <td className="px-3 py-3 font-body text-body-md text-light-on-surface-variant">
                        {v.model}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${vehicleBadgeClass(
                            v.status
                          )}`}
                        >
                          {v.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
};
