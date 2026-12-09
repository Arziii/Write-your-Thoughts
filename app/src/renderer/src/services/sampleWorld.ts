import { countWords } from '../utils'
import type { Book } from '../types'

/**
 * Populate a complete sample novel workspace (chapters, characters, locations,
 * organization, world rule, codex entry, relationships, and a seeded map with pins)
 * using the app's normal IPC endpoints so new beta testers can explore immediately.
 */
export async function createSampleWorld(userId: string): Promise<Book> {
  const { initializeParchmentMap } = await import('../components/world/map-editor/ParchmentMapTools')
  const book = (await window.api.books.create({
    userId,
    title: 'The Lanterns of Oakhaven',
    genre: 'Epic Fantasy',
    description:
      'Along a tide-swept coast where memories can be bottled in salt-glass, an archivist and a storm-ship captain race to relight the drowned beacon of Vael.',
  })) as Book

  const [lyra, bramwell, mirelle] = await Promise.all([
    window.api.characters.create({ bookId: book.id, name: 'Lyra Vance' }) as Promise<{ id: string }>,
    window.api.characters.create({ bookId: book.id, name: 'Captain Bramwell Thorne' }) as Promise<{ id: string }>,
    window.api.characters.create({ bookId: book.id, name: 'Archivist Mirelle' }) as Promise<{ id: string }>,
  ])

  await Promise.all([
    window.api.characters.update({
      id: lyra.id,
      nickname: 'Apprentice Glass-binder',
      personality: 'Resourceful, observant, and fiercely protective of lost memories.',
      notes:
        'Raised on the lower piers of Oakhaven Harbor, Lyra Vance discovered she can tune fractured salt-glass lanterns without losing her own childhood memories.',
    }),
    window.api.characters.update({
      id: bramwell.id,
      nickname: 'Privateer Captain',
      personality: 'Gruff, superstitious at sea, and loyal to his surviving crew.',
      notes:
        'Captain Bramwell Thorne lost half his crew near the Sunken Spire of Vael and refuses to sail past low tide without a lit lantern at the prow.',
    }),
    window.api.characters.update({
      id: mirelle.id,
      nickname: 'Keeper of the Salt Archive',
      personality: 'Measured, secretive, and steeped in three centuries of Tidewatch precedent.',
      notes:
        'Archivist Mirelle guards the ledger of every Tide-Bound Memory pledged to The Tidewatch Guild over three centuries.',
    }),
  ])

  const [harbor, archive, spire] = await Promise.all([
    window.api.locations.create({ bookId: book.id, name: 'Oakhaven Harbor' }) as Promise<{ id: string }>,
    window.api.locations.create({ bookId: book.id, name: 'The Salt Archive' }) as Promise<{ id: string }>,
    window.api.locations.create({ bookId: book.id, name: 'Sunken Spire of Vael' }) as Promise<{ id: string }>,
  ])

  await Promise.all([
    window.api.locations.update({
      id: harbor.id,
      description: 'Terraced stone breakwaters ringing a crescent bay, lit dusk-to-dawn by green Salt-Glass Lanterns.',
      culture: 'Port City governed by coastal salvage charters and guild-licensed lantern wicks.',
    }),
    window.api.locations.update({
      id: archive.id,
      description: 'Carved directly into the eastern chalk cliffs, storing thousands of bottled recollections.',
      culture: 'Monastic Vault tended in silence by sworn archivists of Oakhaven.',
    }),
    window.api.locations.update({
      id: spire.id,
      description: 'A bell-tower lighthouse three leagues offshore that rises from the surf only on spring low tides.',
      notes: 'Drowned Ruin marking the oldest sea-lane into the strait.',
    }),
  ])

  const [guild, rule, codex] = await Promise.all([
    window.api.organizations.create({ bookId: book.id, title: 'The Tidewatch Guild' }) as Promise<{ id: string }>,
    window.api.worldRules.create({ bookId: book.id, title: 'Tide-Bound Memory' }) as Promise<{ id: string }>,
    window.api.codex.create({ bookId: book.id, title: 'Salt-Glass Lanterns' }) as Promise<{ id: string }>,
  ])

  await Promise.all([
    window.api.organizations.update({
      id: guild.id,
      content:
        '<p>Founded to keep coastal shipping safe, <strong>The Tidewatch Guild</strong> licenses lantern-wicks and oversees salvage charters out of Oakhaven Harbor.</p>',
    }),
    window.api.worldRules.update({
      id: rule.id,
      content:
        '<p><strong>Tide-Bound Memory:</strong> Any memory sealed into salt-glass fades from the donor’s mind until the wick burns out or the glass shatters near saltwater.</p>',
    }),
    window.api.codex.update({
      id: codex.id,
      content:
        '<p><strong>Salt-Glass Lanterns</strong> burn colder and steadier than oil lamps, casting an emerald halo that pushes back storm fog across treacherous reefs.</p>',
    }),
  ])

  await Promise.all([
    window.api.relationships.upsert({
      book_id: book.id,
      source_character_id: lyra.id,
      target_character_id: bramwell.id,
      relationship_type: 'Reluctant Allies',
      trust_level: 7,
      affection_level: 5,
      history: 'Bramwell contracted Lyra to mend his cracked bow-lantern before the autumn equinox gale.',
      current_state: 'Bound by a half-paid salvage charter.',
    }),
    window.api.relationships.upsert({
      book_id: book.id,
      source_character_id: lyra.id,
      target_character_id: mirelle.id,
      relationship_type: 'Mentor & Apprentice',
      trust_level: 9,
      affection_level: 8,
      history: 'Mirelle secretly taught Lyra how to read the high-tide cipher inside The Salt Archive.',
      current_state: 'Secretly exchanging coded tide charts.',
    }),
  ])

  const ch1 = (await window.api.chapters.create({
    bookId: book.id,
    title: 'Chapter 1: Embers on the Breakwater',
  })) as { id: string }
  const ch1Html = [
    '<p>At dusk the bells of <strong>Oakhaven Harbor</strong> rang out twice, warning every trawler inside the sea wall before the equinox fog rolled ashore.</p>',
    '<p>On the wet timber quay, <strong>Lyra Vance</strong> cupped her cracked lantern while <strong>Captain Bramwell Thorne</strong> coiled mooring rope beside the gangplank. Far across the grey chop, the fractured crown of the <strong>Sunken Spire of Vael</strong> broke the surface for less than an hour.</p>',
    '<p>"If <strong>Archivist Mirelle</strong> is right about the lower vault," Lyra said softly, glancing toward the cliff lanterns of <strong>The Salt Archive</strong>, "we only get one ebb tide to relight it before the winter storms close the strait."</p>',
  ].join('')
  await window.api.chapters.save({ id: ch1.id, content: ch1Html, wordCount: countWords(ch1Html) })

  const ch2 = (await window.api.chapters.create({
    bookId: book.id,
    title: 'Chapter 2: The Chalk Cliff Vaults',
  })) as { id: string }
  const ch2Html = [
    '<p>High above the harbor stairs, <strong>Archivist Mirelle</strong> unlatched the iron grille of <strong>The Salt Archive</strong> and laid a brass key stamped with the crest of <strong>The Tidewatch Guild</strong> across the slate table.</p>',
    '<p>Hundreds of <strong>Salt-Glass Lanterns</strong> lined the cedar racks like captured stars—each humming faintly with a borrowed afternoon, a forgotten name, or a warning set down under the laws of <strong>Tide-Bound Memory</strong>.</p>',
  ].join('')
  await window.api.chapters.save({ id: ch2.id, content: ch2Html, wordCount: countWords(ch2Html) })

  const atlas = await window.api.maps.create({ bookId: book.id, name: 'The Coast of Oakhaven' })
  await initializeParchmentMap(atlas.id, 'continental-realm', {
    'land-main': 'Oakhaven Coast',
    t1: 'The Salt Archive',
    t2: 'Oakhaven Harbor',
    t3: 'Sunken Spire of Vael',
    'river-1': 'Tidewatch Run',
    'road-1': 'Breakwater Road',
  })
  await Promise.all([
    window.api.maps.savePin({ mapId: atlas.id, locationId: harbor.id, x: 0.58, y: 0.57 }),
    window.api.maps.savePin({ mapId: atlas.id, locationId: archive.id, x: 0.33, y: 0.39 }),
    window.api.maps.savePin({ mapId: atlas.id, locationId: spire.id, x: 0.73, y: 0.62 }),
  ])

  return book
}
