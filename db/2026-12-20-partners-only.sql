-- NRIF lists only its payment partners (card, Wave, Yonna, Ecobank, Remitly/ACE) and never names the company that
-- processes its online payments (NRIF, 2026-12-20). Automatic confirmations used to be recorded as "Card (Modem Pay)";
-- staff now see "Card (automatic)", as new ones are recorded. Safe to re-run.
update activity set actor = replace(actor, ' (Modem Pay)', ' (automatic)') where actor like '% (Modem Pay)';
update activity set text = replace(replace(text, ' (Modem Pay))', ' (automatic))'), ' through Modem Pay', ' online, confirmed automatically') where text like '%Modem Pay%';
update bookings set confirmed_by = replace(confirmed_by, ' (Modem Pay)', ' (automatic)') where confirmed_by like '% (Modem Pay)';
update receipts set payer = replace(payer, ' (Modem Pay)', ' (automatic)') where payer like '% (Modem Pay)';
