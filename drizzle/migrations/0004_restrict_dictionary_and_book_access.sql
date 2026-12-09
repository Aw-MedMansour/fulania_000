DROP POLICY IF EXISTS dict_v2_public_read ON public.dictionary_v2;
CREATE POLICY dict_v2_public_read ON public.dictionary_v2 FOR SELECT TO anon, authenticated USING (status <> 'propose'::entry_status);

ALTER TABLE public.books ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false;
UPDATE public.books SET is_published = true;