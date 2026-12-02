/* ============================================================
   Presenter Pro — starter library (public-domain hymns + KJV)
   ============================================================ */

const s = (label, text) => ({ label, text });

export function seedSongs() {
  return [
    {
      id: 'song-amazing-grace',
      title: 'Amazing Grace',
      author: 'John Newton',
      key: 'G',
      ccli: 'Public Domain',
      tags: ['Grace', 'Opening'],
      themeId: 'theme-midnight-gold',
      slides: [
        s('Verse 1', 'Amazing grace, how sweet the sound\nThat saved a wretch like me\nI once was lost, but now am found\nWas blind, but now I see'),
        s('Verse 2', "'Twas grace that taught my heart to fear\nAnd grace my fears relieved\nHow precious did that grace appear\nThe hour I first believed"),
        s('Verse 3', 'Through many dangers, toils and snares\nI have already come\n\u2019Tis grace hath brought me safe thus far\nAnd grace will lead me home'),
        s('Verse 4', "When we've been there ten thousand years\nBright shining as the sun\nWe've no less days to sing God's praise\nThan when we'd first begun")
      ]
    },
    {
      id: 'song-holy-holy-holy',
      title: 'Holy, Holy, Holy',
      author: 'Reginald Heber',
      key: 'D',
      ccli: 'Public Domain',
      tags: ['Adoration', 'Trinity'],
      themeId: 'theme-cinematic',
      slides: [
        s('Verse 1', 'Holy, holy, holy, Lord God Almighty\nEarly in the morning our song shall rise to Thee\nHoly, holy, holy, merciful and mighty\nGod in three persons, blessed Trinity'),
        s('Verse 2', 'Holy, holy, holy, all the saints adore Thee\nCasting down their golden crowns around the glassy sea\nCherubim and seraphim falling down before Thee\nWhich wert and art and evermore shalt be'),
        s('Verse 3', 'Holy, holy, holy, though the darkness hide Thee\nThough the eye of sinful man Thy glory may not see\nOnly Thou art holy, there is none beside Thee\nPerfect in power, in love and purity'),
        s('Verse 4', 'Holy, holy, holy, Lord God Almighty\nAll Thy works shall praise Thy name in earth and sky and sea\nHoly, holy, holy, merciful and mighty\nGod in three persons, blessed Trinity')
      ]
    },
    {
      id: 'song-come-thou-fount',
      title: 'Come Thou Fount of Every Blessing',
      author: 'Robert Robinson',
      key: 'A',
      ccli: 'Public Domain',
      tags: ['Grace', 'Communion'],
      themeId: 'theme-sanctuary',
      slides: [
        s('Verse 1', 'Come Thou Fount of every blessing\nTune my heart to sing Thy grace\nStreams of mercy never ceasing\nCall for songs of loudest praise'),
        s('Verse 2', 'Teach me some melodious sonnet\nSung by flaming tongues above\nPraise the mount, I\u2019m fixed upon it\nMount of Thy redeeming love'),
        s('Verse 3', 'O to grace how great a debtor\nDaily I\u2019m constrained to be\nLet Thy goodness like a fetter\nBind my wandering heart to Thee'),
        s('Verse 4', 'Prone to wander, Lord, I feel it\nProne to leave the God I love\nHere\u2019s my heart, O take and seal it\nSeal it for Thy courts above')
      ]
    },
    {
      id: 'song-blessed-assurance',
      title: 'Blessed Assurance',
      author: 'Fanny Crosby',
      key: 'D',
      ccli: 'Public Domain',
      tags: ['Assurance', 'Testimony'],
      themeId: 'theme-ocean',
      slides: [
        s('Verse 1', 'Blessed assurance, Jesus is mine\nO what a foretaste of glory divine\nHeir of salvation, purchase of God\nBorn of His Spirit, washed in His blood'),
        s('Chorus', 'This is my story, this is my song\nPraising my Savior all the day long\nThis is my story, this is my song\nPraising my Savior all the day long'),
        s('Verse 2', 'Perfect submission, perfect delight\nVisions of rapture now burst on my sight\nAngels descending bring from above\nEchoes of mercy, whispers of love'),
        s('Verse 3', 'Perfect submission, all is at rest\nI in my Savior am happy and blest\nWatching and waiting, looking above\nFilled with His goodness, lost in His love')
      ]
    },
    {
      id: 'song-be-thou-my-vision',
      title: 'Be Thou My Vision',
      author: 'Ancient Irish, trans. Mary Byrne',
      key: 'E',
      ccli: 'Public Domain',
      tags: ['Devotion', 'Prayer'],
      themeId: 'theme-ivory',
      slides: [
        s('Verse 1', 'Be Thou my vision, O Lord of my heart\nNaught be all else to me, save that Thou art\nThou my best thought by day or by night\nWaking or sleeping, Thy presence my light'),
        s('Verse 2', 'Be Thou my wisdom, and Thou my true word\nI ever with Thee and Thou with me, Lord\nThou my great Father, I Thy true son\nThou in me dwelling, and I with Thee one'),
        s('Verse 3', 'Riches I heed not, nor man\u2019s empty praise\nThou mine inheritance, now and always\nThou and Thou only, first in my heart\nHigh King of heaven, my treasure Thou art'),
        s('Verse 4', 'High King of heaven, my victory won\nMay I reach heaven\u2019s joys, O bright heaven\u2019s sun\nHeart of my own heart, whatever befall\nStill be my vision, O ruler of all')
      ]
    },
    {
      id: 'song-doxology',
      title: 'Doxology',
      author: 'Thomas Ken',
      key: 'G',
      ccli: 'Public Domain',
      tags: ['Benediction', 'Closing'],
      themeId: 'theme-lower-third',
      slides: [
        s('Doxology', 'Praise God, from whom all blessings flow\nPraise Him, all creatures here below\nPraise Him above, ye heavenly host\nPraise Father, Son, and Holy Ghost. Amen.')
      ]
    }
  ];
}

export function seedVerses() {
  return [
    {
      id: 'verse-john-316',
      reference: 'John 3:16',
      translation: 'KJV',
      slides: [
        s(
          'John 3:16',
          'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'
        )
      ]
    },
    {
      id: 'verse-psalm-23',
      reference: 'Psalm 23:1-3',
      translation: 'KJV',
      slides: [
        s('Psalm 23:1', 'The LORD is my shepherd; I shall not want.'),
        s('Psalm 23:2', 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.'),
        s('Psalm 23:3', 'He restoreth my soul: he leadeth me in the paths of righteousness for his name\u2019s sake.')
      ]
    },
    {
      id: 'verse-philippians-413',
      reference: 'Philippians 4:13',
      translation: 'KJV',
      slides: [s('Philippians 4:13', 'I can do all things through Christ which strengtheneth me.')]
    },
    {
      id: 'verse-isaiah-4031',
      reference: 'Isaiah 40:31',
      translation: 'KJV',
      slides: [
        s(
          'Isaiah 40:31',
          'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.'
        )
      ]
    },
    {
      id: 'verse-romans-828',
      reference: 'Romans 8:28',
      translation: 'KJV',
      slides: [
        s('Romans 8:28', 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.')
      ]
    },
    {
      id: 'verse-proverbs-356',
      reference: 'Proverbs 3:5-6',
      translation: 'KJV',
      slides: [
        s('Proverbs 3:5', 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.'),
        s('Proverbs 3:6', 'In all thy ways acknowledge him, and he shall direct thy paths.')
      ]
    },
    {
      id: 'verse-jeremiah-2911',
      reference: 'Jeremiah 29:11',
      translation: 'KJV',
      slides: [
        s('Jeremiah 29:11', 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.')
      ]
    },
    {
      id: 'verse-psalm-91',
      reference: 'Psalm 91:1-2',
      translation: 'KJV',
      slides: [
        s('Psalm 91:1', 'He that dwelleth in the secret place of the most High shall abide under the shadow of the Almighty.'),
        s('Psalm 91:2', 'I will say of the LORD, He is my refuge and my fortress: my God; in him will I trust.')
      ]
    }
  ];
}

export function seedServices() {
  return [
    {
      id: 'service-sunday-morning',
      name: 'Sunday Morning Service',
      date: new Date().toISOString().slice(0, 10),
      notes: 'Prelude at 9:45 · Doors open 10:00',
      items: [
        {
          id: 'item-seed-1',
          type: 'song',
          refId: 'song-amazing-grace',
          title: 'Amazing Grace',
          subtitle: 'John Newton',
          themeId: 'theme-midnight-gold',
          slides: [
            s('Verse 1', 'Amazing grace, how sweet the sound\nThat saved a wretch like me\nI once was lost, but now am found\nWas blind, but now I see'),
            s('Verse 2', "'Twas grace that taught my heart to fear\nAnd grace my fears relieved\nHow precious did that grace appear\nThe hour I first believed")
          ]
        },
        {
          id: 'item-seed-2',
          type: 'scripture',
          refId: 'verse-john-316',
          title: 'John 3:16',
          subtitle: 'KJV',
          themeId: 'theme-cinematic',
          slides: [
            s(
              'John 3:16',
              'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'
            )
          ]
        }
      ]
    }
  ];
}
