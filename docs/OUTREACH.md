# Outreach plan

The project needs three kinds of help. Native speakers of Lhasa Tibetan can check pronunciations
and spellings. Learners and teachers can try the tools and say what is confusing. People who work
on Tibetan language technology can criticise the rules and the data format. This page lists where
to find each group and in what order to approach them.

## Principles

Every message follows four rules.

1. It talks about language only and stays away from politics.
2. It says plainly that the data was drafted with AI, has not been checked by native speakers,
   and that the maintainers are not native speakers.
3. It never suggests that another organisation endorses the project.
4. It asks for a small, concrete task with a time estimate, such as checking 50 words in about
   20 minutes.

Volunteers are never asked for their real name, location or contact details. Contributions are
public, so the project only recruits in places where people can take part safely, and asks
trusted advisers before reaching new communities.

## Done inside this repository

These steps carry no risk to anyone outside the project, so the maintainers did them directly.

- The README explains the project in plain language and tells native speakers exactly how to help.
- Open issues invite specific kinds of help: checking pronunciations (#11), reviewing the
  convention's disputed rows (#12), and criticising the phonetic scheme (#13).

## Next steps for the owner

These steps speak for the project in public or need an account, so the owner decides on each one.
The maintainers have draft messages for steps 3 to 6 and share them with the owner privately.

| Step | What                                                                                                      | Why it matters                                                   |
| ---- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1    | Enable GitHub Pages so the annotator has a real link (see `.github/workflows/pages.yml`).                 | Volunteers cannot use a raw file link.                           |
| 2    | Set the repository description and topics (text below); the build environment cannot change settings.     | People find the project through GitHub search and topics.        |
| 3    | Send a short technical note to OpenPecha and Esukhia (GitHub Discussions or email, not bug trackers).     | They are the closest open Tibetan NLP community.                 |
| 4    | Ask the Tibetan Wikipedia community for native reviewers, in Tibetan and English.                         | It is the best route to native speakers who care about spelling. |
| 5    | Propose one line in the awesome-tibetan-nlp list and introduce the project in the TibetTech Slack.        | Lasting visibility for little effort.                            |
| 6    | Email a few teachers and creators of Lhasa Tibetan courses and ask for honest feedback.                   | Learners are the main users of the extension.                    |
| 7    | Publish the data on Hugging Face and Zenodo with a DOI, once at least 200 entries are native-verified.    | Researchers cite datasets with a DOI.                            |
| 8    | Decide whether to publish the extension in the Chrome Web Store (drafts in `extension/STORE-LISTING.md`). | Most users will not install an unpacked extension.               |

## Channels to avoid for now

News outlets and large social-media platforms are not used until a trusted adviser recommends a
safe approach. Mass mailings and cross-posting the same text to many
communities are never used.

## Repository description and topics

Description: Open spelling convention, pronunciation annotator and offline Chrome extension for
Lhasa colloquial Tibetan (draft data, native review wanted)

Website: https://tsheg-lab.github.io/colloquial-tibetan/

Topics: tibetan, lhasa-tibetan, g2p, pronunciation, orthography, low-resource-languages,
chrome-extension, open-data, nlp, linguistics

The channels named above were found by desk research. Check that each one still exists and
accepts this kind of message before using it.
