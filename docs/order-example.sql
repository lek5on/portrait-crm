SELECT o.id, c.name AS client, o.channel,
       s.name AS status, o.paid, o.budget, o.deadline
FROM orders o
JOIN clients c ON c.id = o.client
JOIN stages s ON s.id = o.status
WHERE o.id = 1043;
SELECT size, people, price,
       CASE WHEN count(*) OVER () = count(price) OVER ()
            THEN sum(price) OVER () END AS total
FROM items
WHERE parent = 1043
ORDER BY id;
SELECT h.at, p.name AS previous, s.name AS current_stage
FROM history h
LEFT JOIN stages p ON p.id = h.prev
JOIN stages s ON s.id = h.stage
WHERE h.parent = 1043
ORDER BY h.at, h.id;