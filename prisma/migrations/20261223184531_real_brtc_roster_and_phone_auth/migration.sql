-- AlterTable
ALTER TABLE "User" ADD COLUMN     "fatherName" TEXT;

-- Clear placeholder demo queues/students and load real BRTC-SICIP 6th Round Morning Shift roster
DELETE FROM "QueueSession";
DELETE FROM "User" WHERE "id" LIKE 'usr_student_%';

-- Update Admin account to support phone login (01700000000) & default password (123456)
UPDATE "User"
SET "phone" = '01700000000',
    "passwordHash" = '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K',
    "updatedAt" = NOW()
WHERE "rollNo" = 'ADMIN-01';

-- Insert 25 real BRTC-SICIP Morning Shift (Shift 1) students with default password (123456)
INSERT INTO "User" ("id", "rollNo", "name", "fatherName", "phone", "email", "avatarUrl", "gender", "shift", "role", "passwordHash", "isActive", "createdAt", "updatedAt")
VALUES
('brtc_s1_03', '03', 'BIPLOB HOSEN', 'BELLAL HOSEN', '01788030162', NULL, '/api/avatar?roll=03&name=BIPLOB%20HOSEN&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_07', '07', 'ABU RAIHAN', 'MD AZAHER ALI', '01969312299', NULL, '/api/avatar?roll=07&name=ABU%20RAIHAN&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_15', '15', 'MD AMINUR', 'MD MIZANUR MOLLAH', '01641124232', NULL, '/api/avatar?roll=15&name=MD%20AMINUR&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_21', '21', 'ISHTIAK HOSSAIN', 'MD NUR NOBI', '01620273803', NULL, '/api/avatar?roll=21&name=ISHTIAK%20HOSSAIN&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_22', '22', 'MD SHAKIL AHMAD', 'MD ALAM HOWLADER', '01964151517', NULL, '/api/avatar?roll=22&name=MD%20SHAKIL%20AHMAD&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_24', '24', 'RADHANATH BAIDYA', 'RAMESH CHANDRA BAIDYA', '01976335116', NULL, '/api/avatar?roll=24&name=RADHANATH%20BAIDYA&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_27', '27', 'MD SOHEL RANA', 'MD ABDUR RAZZAK', '01973083527', NULL, '/api/avatar?roll=27&name=MD%20SOHEL%20RANA&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_29', '29', 'MD RABIUL ISLAM', 'MD ABDUS SUBAHAN', '01745867520', NULL, '/api/avatar?roll=29&name=MD%20RABIUL%20ISLAM&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_31', '31', 'MD YEAFOR ALI DIPU', 'MD YEAD ALI MIAH', '01640543327', NULL, '/api/avatar?roll=31&name=MD%20YEAFOR%20ALI%20DIPU&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_32', '32', 'MD SIAM HAWLADER', 'SIRAJ UDDIN', '01406586228', NULL, '/api/avatar?roll=32&name=MD%20SIAM%20HAWLADER&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_37', '37', 'MARUF MAZUMDER', 'MD ALAM MAZUMDER', '01859928693', NULL, '/api/avatar?roll=37&name=MARUF%20MAZUMDER&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_59', '59', 'SAJJADUL ISLAM MEHEDI', 'MD SIRATUL MUSTAKIM', '4682752466', NULL, '/api/avatar?roll=59&name=SAJJADUL%20ISLAM%20MEHEDI&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_66', '66', 'MD BULBUL MIA', 'MD MAJID MIA', '01872603125', NULL, '/api/avatar?roll=66&name=MD%20BULBUL%20MIA&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_71', '71', 'MOHAMMAD ABU BAKAR', 'ABDUL LATIF', '01333192005', NULL, '/api/avatar?roll=71&name=MOHAMMAD%20ABU%20BAKAR&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_93', '93', 'MEHEDI HASAN TAMIM', 'KAMRUZZAMAN BHUYAN', '01865707647', NULL, '/api/avatar?roll=93&name=MEHEDI%20HASAN%20TAMIM&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_98', '98', 'ABU SAYED', 'MD BOSHIR UDDIN', '01410763445', NULL, '/api/avatar?roll=98&name=ABU%20SAYED&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_122', '122', 'MD FAHIM HOSSEN', 'MD LAL MIA', '01929068730', NULL, '/api/avatar?roll=122&name=MD%20FAHIM%20HOSSEN&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_125', '125', 'MD MAHAMUDUL HASAN', 'MD DIN ISLAM', '01817860733', NULL, '/api/avatar?roll=125&name=MD%20MAHAMUDUL%20HASAN&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_137', '137', 'MD RAKIB RAIHAN', 'HARUN OR RASID', '01676533232', NULL, '/api/avatar?roll=137&name=MD%20RAKIB%20RAIHAN&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_155', '155', 'THASIN SIAM', 'GOLAM SARWAR', '01602404717', NULL, '/api/avatar?roll=155&name=THASIN%20SIAM&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_165', '165', 'MD AL AMIN', 'MD ANSAR ALI', '01737312393', NULL, '/api/avatar?roll=165&name=MD%20AL%20AMIN&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_184', '184', 'MD AMINUL ISLAM', 'MD MUSA PRAMANIK', '01773292141', NULL, '/api/avatar?roll=184&name=MD%20AMINUL%20ISLAM&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_186', '186', 'MD YEASIN ARAFAT', 'MD IBRAHIM', '01533074018', NULL, '/api/avatar?roll=186&name=MD%20YEASIN%20ARAFAT&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_199', '199', 'MD FAHAD FAISAL', 'MD REZAUL KARIM', '01581903192', NULL, '/api/avatar?roll=199&name=MD%20FAHAD%20FAISAL&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW()),
('brtc_s1_204', '204', 'MD. TANVIR HOSSAIN', 'MD SANA ULLAH', '01793937086', NULL, '/api/avatar?roll=204&name=MD.%20TANVIR%20HOSSAIN&gender=MALE', 'MALE', 'SHIFT_1', 'STUDENT', '$2b$10$VmlKjGy7s6q95udZKcxH7OXD08m32OotWtgP7bWbklPUk1UFZjK7K', true, NOW(), NOW())
ON CONFLICT ("rollNo") DO UPDATE SET
  "name" = EXCLUDED."name",
  "fatherName" = EXCLUDED."fatherName",
  "phone" = EXCLUDED."phone",
  "avatarUrl" = EXCLUDED."avatarUrl",
  "passwordHash" = EXCLUDED."passwordHash",
  "updatedAt" = NOW();
