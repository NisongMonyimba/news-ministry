# Bible study guide authoring

An approved publication can add a `studyGuide` object. Nothing substantive is generated automatically. Set `approved: true` only after ministry review. A guide requires a title and the publication's validated `primaryScripture`.

Optional arrays are `objectives`, `openingQuestions`, `biblicalContext`, `observations`, `interpretiveDiscussion`, `supportingScripture`, `reflectionQuestions`, `practicalApplication`, `prayerPoints`, and `additionalReading`. Only populated sections appear in the published edition. `supportingScripture` entries are validated Scripture references. The guide remains attached to its permanent publication URL; it is not a fabricated standalone study.

Editorial template:

```json
{
  "primaryScripture": "[approved reference]",
  "studyGuide": {
    "approved": true,
    "title": "[approved study title]",
    "objectives": ["[ministry-authored objective]"],
    "openingQuestions": [],
    "biblicalContext": [],
    "observations": [],
    "interpretiveDiscussion": [],
    "supportingScripture": [],
    "reflectionQuestions": [],
    "practicalApplication": [],
    "prayerPoints": [],
    "additionalReading": []
  }
}
```

Keep unapproved drafts in `.news-private`. Validate with `npm run publish -- study-guides-validate`, then build and review the resulting edition and Scripture index. The template is a structure only; it does not supply theological answers or prayer content.
