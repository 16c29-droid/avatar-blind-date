CREATE TABLE public.players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token uuid NOT NULL UNIQUE,
  nickname text NOT NULL,
  mbti text NOT NULL,
  avatar jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.players TO service_role;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.queue (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX queue_joined_at_idx ON public.queue (joined_at);
GRANT ALL ON public.queue TO service_role;
ALTER TABLE public.queue ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  a_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  b_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'chat',
  created_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL DEFAULT (now() + interval '3 minutes'),
  a_choice text,
  b_choice text,
  a_selfie text,
  b_selfie text,
  a_insta text,
  b_insta text
);
CREATE INDEX rooms_a_id_idx ON public.rooms (a_id, created_at DESC);
CREATE INDEX rooms_b_id_idx ON public.rooms (b_id, created_at DESC);
GRANT ALL ON public.rooms TO service_role;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_room_id_idx ON public.messages (room_id, id);
CREATE INDEX messages_sender_id_idx ON public.messages (sender_id);
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Puts a player in the queue, or pairs them with the longest-waiting player.
CREATE FUNCTION public.join_queue(p_player uuid) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_room uuid;
  v_other uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(778899);
  SELECT id INTO v_room FROM public.rooms
    WHERE status = 'chat' AND (a_id = p_player OR b_id = p_player)
      AND now() < ends_at + interval '60 seconds'
    ORDER BY created_at DESC LIMIT 1;
  IF v_room IS NOT NULL THEN
    DELETE FROM public.queue WHERE player_id = p_player;
    RETURN v_room;
  END IF;
  SELECT player_id INTO v_other FROM public.queue
    WHERE player_id <> p_player AND last_seen > now() - interval '12 seconds'
    ORDER BY joined_at LIMIT 1;
  IF v_other IS NULL THEN
    INSERT INTO public.queue (player_id) VALUES (p_player)
      ON CONFLICT (player_id) DO UPDATE SET last_seen = now();
    RETURN NULL;
  END IF;
  DELETE FROM public.queue WHERE player_id IN (v_other, p_player);
  INSERT INTO public.rooms (a_id, b_id) VALUES (v_other, p_player) RETURNING id INTO v_room;
  RETURN v_room;
END $$;
REVOKE EXECUTE ON FUNCTION public.join_queue(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_queue(uuid) TO service_role;

-- Records O/X. X ends the date at any time; O counts only after the 3 minutes; two O's match.
CREATE FUNCTION public.submit_choice(p_room uuid, p_player uuid, p_choice text) RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  UPDATE public.rooms SET
    a_choice = CASE WHEN a_id = p_player THEN p_choice ELSE a_choice END,
    b_choice = CASE WHEN b_id = p_player THEN p_choice ELSE b_choice END,
    status = CASE
      WHEN p_choice = 'x' THEN 'ended'
      WHEN (CASE WHEN a_id = p_player THEN b_choice ELSE a_choice END) = 'o' THEN 'matched'
      ELSE status END
  WHERE id = p_room AND status = 'chat'
    AND (a_id = p_player OR b_id = p_player)
    AND p_choice IN ('o', 'x')
    AND (p_choice = 'x' OR now() >= ends_at);
$$;
REVOKE EXECUTE ON FUNCTION public.submit_choice(uuid, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_choice(uuid, uuid, text) TO service_role;

-- Data-free realtime pings; clients refetch through the server on each ping.
CREATE FUNCTION public.ring_room() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_TABLE_NAME = 'messages' THEN
    PERFORM realtime.send('{}'::jsonb, 'ping', 'room:' || NEW.room_id::text, false);
  ELSE
    PERFORM realtime.send('{}'::jsonb, 'ping', 'room:' || NEW.id::text, false);
    IF TG_OP = 'INSERT' THEN
      PERFORM realtime.send('{}'::jsonb, 'ping', 'queue:' || NEW.a_id::text, false);
      PERFORM realtime.send('{}'::jsonb, 'ping', 'queue:' || NEW.b_id::text, false);
    END IF;
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.ring_room() FROM public, anon, authenticated;

CREATE TRIGGER messages_ring AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.ring_room();
CREATE TRIGGER rooms_ring AFTER INSERT OR UPDATE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.ring_room();