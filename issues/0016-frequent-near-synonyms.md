# 0016: frequent Greek words that shared an English word

## Decision

Each row gives words that printed the same English and now do not. The first word in
each row kept the shared gloss unless marked.

| Was shared | Now |
|---|---|
| receive | λαμβάνω take (was receive), δέχομαι receive, κομίζω collect, ἀπέχω have-from, ἀπολαμβάνω take-back |
| take | αἴρω lift (was take), παραλαμβάνω take-along, ἐπιλαμβάνομαι take-hold, μεταλαμβάνω take-share |
| give | δίδωμι give, ἀποδίδωμι give-back, χαρίζομαι grant |
| another | ἄλλος other, ἕτερος different |
| send | πέμπω send, ἀποστέλλω dispatch, ἐξαποστέλλω dispatch-out |
| ask | ἐρωτάω ask, αἰτέω request, ἐπερωτάω question, πυνθάνομαι inquire |
| good | ἀγαθός good, καλός fine |
| want | θέλω want, βούλομαι intend |
| go, come | πορεύομαι go, ὑπάγω go-off, εἴσειμι go-in; ἔρχομαι come, ἥκω have-come, δεῦρο hither, δεῦτε hither-all |
| say, do, know, call | φημί affirm, πράσσω practice, ἐπίσταμαι be-acquainted, φωνέω call-aloud |
| house, crowd, world | οἰκία home, πλῆθος multitude, οἰκουμένη inhabited-earth |
| temple | ἱερόν temple, ναός sanctuary, ἱερός sacred |
| time, life, way, power | καιρός season, βίος livelihood, τρόπος manner, κράτος might |
| gentiles, people | ἔθνος nation (was the plural seed "gentiles"), ἐθνικός of-the-nations, δῆμος populace |
| leave, stand, eat, keep | καταλείπω leave-behind, ἀπολείπω leave-off, ἐφίστημι stand-by, τρώγω chew, φυλάσσω guard |
| many, indeed, be, must | ἱκανός sufficient, γέ at-least, ἔνι there-is, ἀνάγκη necessity |
| seek, think, sit, teach, bear | ἐπιζητέω seek-after, ἐκζητέω seek-out, δοκέω seem, καθέζομαι be-seated, κατηχέω instruct, τίκτω give-birth |

Seed errors fixed along the way: δέω is "bind" and δεῖ is "must" (the source had filed
δεῖ under δέω, so "bind" printed "must"; see patches/grc.tsv); πῆχυς is "cubit" (was
"hour"); πτῶμα is "corpse" (was "body").

## Reasons for the less obvious ones

- λαμβάνω is the active "take" as well as "receive" ("take, eat", Matthew 26:26);
  δέχομαι is the receiving of what is offered.
- αἴρω is to lift, and so to carry or take away: "lift the cross" (Matthew 16:24),
  "lift the sin of the world" (John 1:29). "Lift-up" was tried (2027-01-01) and put
  back the same day. About a third of the uses are of taking a thing away ("what he has
  is lifted from him", Matthew 13:12; "they lifted the lord out of the tomb", John
  20:2), and English "lift" covers raising and removing alike, where "lift-up" fixes a
  direction. In John 15:2 whether the fruitless branch is raised or removed is disputed
  (verse 6 has branches thrown outside), and "lift" leaves it open. ἐπαίρω, the same
  verb with ἐπί, is always upward (eyes, hands, a voice) and keeps "lift-up", so the
  prefix shows.
- ἄλλος is another of the same kind and ἕτερος another of a different kind; both stand
  in Galatians 1:6-7.
- ἀποστέλλω (the verb of "apostle") and πέμπω stand together in John 20:21.
- ναός is the inner building and ἱερόν the whole precinct. "Destroy this sanctuary"
  (John 2:19) uses ναός.
- καλός is good as fine or fitting ("the fine shepherd", John 10:11); ἀγαθός is good
  as beneficial.
- ἔθνος is any nation, Israel included (John 11:50). "Gentiles" was a reading.

## Left for the owner

- ἀφίημι (143) prints "leave". It covers leaving, letting, releasing a debt and
  forgiving. ἄφεσις prints "forgiveness".
- δοῦλος, διάκονος and παῖς all print "servant"; δουλεύω, διακονέω and λατρεύω all
  print "serve".
- πονηρός and κακός both print "evil".
- κρίσις and κρίμα both print "judgment".
- μονογενής prints "only", the same as μόνος.
- θέλω prints "want", a word the owner set aside for Hebrew chaphets (issue 0003).
- γεννάω prints "bear" for a father's begetting and a mother's bearing alike.
- ῥέω holds two unrelated verbs in the source ("flow" and "be said").
