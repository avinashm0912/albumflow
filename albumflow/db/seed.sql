-- Sample data, loaded only when the projects table is empty
INSERT INTO projects (id,name,client,company,photographer,wedding_date,location,album_type,qty,notes,stage,created_at) VALUES
 ('P001','Laurent & Amélie Wedding','Laurent & Amélie Moreau','Lumière Photography','Jean-Claude Renard','2025-06-14','Bordeaux, France','30x30 cm Premium',2,'Priority delivery requested.',6,'2025-06-15'),
 ('P002','Dubois Family Wedding','Sophie & Étienne Dubois','Fleur de Studio','Marie Fontaine','2025-05-03','Lyon, France','40x40 cm Deluxe',1,'',7,'2025-05-04'),
 ('P003','Rousseau Spring Wedding','Camille & Hugo Rousseau','Lumière Photography','Jean-Claude Renard','2025-07-20','Nice, France','20x20 cm Standard',1,'Client wants rush delivery.',3,'2025-07-21');

INSERT INTO stage_history (project_id,stage,completed_on,actor,note) VALUES
 ('P001',1,'2025-06-15','Jean-Claude Renard','320 photos uploaded.'),
 ('P001',2,'2025-06-22','Priya Sharma','180 images selected and edited.'),
 ('P001',3,'2025-07-01','Amélie Moreau','Client selected 120 images.'),
 ('P001',4,'2025-07-10','Priya Sharma','Album layout approved, sent to press.'),
 ('P001',5,'2025-07-18','Rajesh Print House','Both albums printed and ready for pickup.'),
 ('P001',6,NULL,NULL,''),
 ('P002',1,'2025-05-04','Marie Fontaine','410 photos uploaded.'),
 ('P002',2,'2025-05-12','Arjun Mehta','200 images edited.'),
 ('P002',3,'2025-05-19','Sophie Dubois','140 images selected.'),
 ('P002',4,'2025-05-28','Arjun Mehta','Album designed and sent to press.'),
 ('P002',5,'2025-06-05','Rajesh Print House','Album printed.'),
 ('P002',6,'2025-06-07','Vikram Nair','All pages validated, no issues.'),
 ('P002',7,'2025-06-10','FedEx IN-FR','Tracking: 7489234891. Delivered to Fleur de Studio.'),
 ('P003',1,'2025-07-21','Jean-Claude Renard','280 photos uploaded.'),
 ('P003',2,'2025-07-28','Priya Sharma','160 images edited, gallery shared.'),
 ('P003',3,NULL,NULL,'');

SELECT setval('project_seq', 3);
