-- phpMyAdmin SQL Dump
-- version 5.2.2
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Generation Time: Jul 06, 2026 at 10:38 PM
-- Server version: 11.4.12-MariaDB
-- PHP Version: 8.4.22

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `bispacen_future`
--

-- --------------------------------------------------------

--
-- Table structure for table `assessments`
--

CREATE TABLE `assessments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `title` text NOT NULL,
  `description` longtext DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `assessments`
--

INSERT INTO `assessments` (`id`, `title`, `description`, `created_at`, `updated_at`) VALUES
(1, 'قياس مهارات المستقبل لطلبة المرحلة الثانوية (الموهوبين)', 'يُعَدّ قياس مهارات المستقبل لطلبة المرحلة الثانوية الموهوبين أداة علمية محكمة ُصممت لتشخيص مستوى امتلاك\r\nالطلبة لمجموعة من القدرات في المجالات المعرفية والرقمية والشخصية والاجتماعية التي تُعَدّ أسا ًسا للتكيُّف مع متطلبات\r\nالقرن الحادي والعشرين ومواجهة التحولات المتسارعة في المجتمع وسوق العمل. ولا يقتصر المقياس على قياس\r\nالمهارات الأكاديمية التقليدية، بل يتجاوزها إلى استكشاف عناصر التفكير النقدي والإبداعي، والكفاءة الرقمية، والمرونة\r\nالشخصية، ومهارات التعاون والتواصل، بما يوفّر صورة شاملة عن جاهزية الطالب للمستقبل. ويُسهم هذا المقياس في\r\nالكشف عن نقاط القوة ومجالات التحسين لدى الطلبة الموهوبين، الأمر الذي يُتيح تصميم برامج تعليمية وإثرائية أكثر دقة\r\nوفاعلية، تحقق المواءمة بين التوجهات العالمية في تنمية مهارات المستقبل، والأولويات الوطنية المرتبطة برؤية المملكة\r\n .2030ويتضمن المقياس  40عبارة تقيس مستوى امتلاك طلبة المرحلة الثانوية الموهوبين لمهارات المستقبل من\r\nخلال أربعة مجالات رئيسية', '2025-09-12 19:23:25', '2025-09-24 11:48:36');

-- --------------------------------------------------------

--
-- Table structure for table `categories`
--

CREATE TABLE `categories` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `title` text NOT NULL,
  `description` longtext DEFAULT NULL,
  `assessment_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `categories`
--

INSERT INTO `categories` (`id`, `title`, `description`, `assessment_id`, `created_at`, `updated_at`) VALUES
(1, 'المهارات الذهنية', 'تتضمن  10فقرات تقيس قدرة الطالب على التفكير النقدي والتحليلي والإبداعي، وحل\r\nالمشكلات المعقدة، واتخاذ القرارات الرشيدة؛ بما يضمن التعامل مع مواقف جديدة بمرونة وابتكار', 1, '2025-09-12 20:25:26', '2025-09-13 19:10:42'),
(2, 'المهارات الرقمية', 'تتضمن  10فقرات تقيس قدرة الطالب على التعامل مع التقنية، وإدارة المعلومات، وضمان\r\nالاستخدام الآمن والمسؤول للأدوات الرقمية، إلى جانب توظيفها في التعلم والإنتاجية', 1, '2025-09-12 20:29:03', '2025-09-13 19:11:02'),
(3, 'المهارات الشخصية', 'تتضمن  10فقرات تقيس قدرة الطالب على إدارة الذات مثل المرونة، الانضباط، المبادرة،\r\nوالقدرة على التعلم المستمر', 1, '2025-09-12 20:29:08', '2025-09-13 19:11:17'),
(4, 'المهارات الاجتماعية', 'تتضمن  10فقرات تغطي مهارات التواصل الفعّال، التعاون، العمل بروح الفريق،\r\nوالقدرة على بناء علاقات إيجابية، بما يعزز المواطنة الفاعلة والمسؤولية المجتمعية', 1, '2025-09-13 19:11:34', '2025-09-16 00:39:59');

-- --------------------------------------------------------

--
-- Table structure for table `options`
--

CREATE TABLE `options` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `title` text NOT NULL,
  `weight` double NOT NULL,
  `type` enum('positive','negative') DEFAULT NULL,
  `category_id` bigint(20) UNSIGNED DEFAULT NULL,
  `assessment_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `options`
--

INSERT INTO `options` (`id`, `title`, `weight`, `type`, `category_id`, `assessment_id`, `created_at`, `updated_at`) VALUES
(1, 'دائما', 5, 'positive', NULL, 1, '2025-09-13 18:05:32', '2025-09-13 19:21:21'),
(2, 'غالبًا', 4, 'positive', NULL, 1, '2025-09-13 19:21:16', '2025-09-13 19:21:16'),
(3, 'أحيانًا', 3, 'positive', NULL, 1, '2025-09-13 19:21:31', '2025-09-13 19:21:31'),
(4, 'نادرا ً', 2, 'positive', NULL, 1, '2025-09-13 19:21:52', '2025-09-13 19:21:52'),
(5, 'إطلاقًا', 1, 'positive', NULL, 1, '2025-09-13 19:22:08', '2025-09-13 19:22:08'),
(6, 'دائما', 1, 'negative', NULL, 1, '2025-09-13 18:05:32', '2025-09-13 19:21:21'),
(7, 'غالبًا', 2, 'negative', NULL, 1, '2025-09-13 19:21:16', '2025-09-13 19:21:16'),
(8, 'أحيانًا', 3, 'negative', NULL, 1, '2025-09-13 19:21:31', '2025-09-13 19:21:31'),
(9, 'نادرا ً', 4, 'negative', NULL, 1, '2025-09-13 19:21:52', '2025-09-13 19:21:52'),
(10, 'إطلاقًا', 5, 'negative', NULL, 1, '2025-09-13 19:22:08', '2025-09-13 19:22:08');

-- --------------------------------------------------------

--
-- Table structure for table `questions`
--

CREATE TABLE `questions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `description` longtext DEFAULT NULL,
  `type` enum('positive','negative') DEFAULT NULL,
  `sort` int(11) DEFAULT NULL,
  `is_tf` enum('yes','no') NOT NULL DEFAULT 'no',
  `category_id` bigint(20) UNSIGNED DEFAULT NULL,
  `skill_id` bigint(20) UNSIGNED DEFAULT NULL,
  `assessment_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `questions`
--

INSERT INTO `questions` (`id`, `description`, `type`, `sort`, `is_tf`, `category_id`, `skill_id`, `assessment_id`, `created_at`, `updated_at`) VALUES
(1, 'أطرح أسئلة عميقة تساعدني على التحقق من صحة المعلومات', 'positive', NULL, 'no', 1, 1, 1, '2025-09-13 18:38:24', '2025-09-15 09:38:58'),
(2, 'أبحث عن أوجه القصور أو التحيز في النصوص أو الأفكار التي أقرأها', 'positive', NULL, 'no', 1, 1, 1, '2025-09-13 18:38:43', '2025-09-15 09:39:22'),
(4, 'أميل إلى شراء ما يعجبني أو يثير انتباهي دون تخطيط', 'negative', NULL, 'no', 1, 2, 1, '2025-09-15 09:40:35', '2025-09-25 09:19:49'),
(5, 'أستطيع التمييز بين الحاجة والرغبة في إدارة المصاريف', 'positive', NULL, 'no', 1, 2, 1, '2025-09-15 09:40:46', '2025-09-25 09:20:21'),
(6, 'أُقسّم دخلي الشهري بين احتياجات أساسية وادخار واستثمار و ترفيه', 'positive', NULL, 'no', 1, 2, 1, '2025-09-15 09:40:54', '2025-09-25 09:22:43'),
(7, 'أستخدم مخيلتي لإيجاد حلول للمشاكل التي تواجهني دراسيًّا وحياتيًّا.', 'positive', NULL, 'no', 1, 3, 1, '2025-09-15 09:42:16', '2025-09-15 09:42:16'),
(8, 'أجد طرقًا مبتكرة لتجاوز العقبات التي تعترض عملي أو دراستي', 'positive', NULL, 'no', 1, 3, 1, '2025-09-15 09:42:28', '2025-09-15 09:42:28'),
(9, 'أبحث عن أكثر من طريقة لحل المشكلة نفسها', 'positive', NULL, 'no', 1, 4, 1, '2025-09-15 09:43:17', '2025-09-15 09:43:17'),
(10, 'أفضل اتباع الحلول الجاهزة بدلًا من البحث عن بدائل جديدة.', 'negative', NULL, 'no', 1, 4, 1, '2025-09-15 09:43:25', '2025-09-15 09:43:25'),
(11, 'أتعلم من أخطائي السابقة وأستخدمها في تطوير حلول جديدة', 'positive', NULL, 'no', 1, 4, 1, '2025-09-15 09:43:37', '2025-09-15 09:43:37'),
(12, 'بإمكاني استخدام البرامج والتطبيقات الرقمية ( مثل برامج الأوفيس وتطبيقات الحاسوب وأدوات الذكاء الاصطناعي) لإنجاز مهامي اليومية', 'positive', NULL, 'no', 2, 5, 1, '2025-09-15 09:44:37', '2025-09-15 09:44:37'),
(13, 'بإمكاني الوصول إلى حلول تقنية عند مواجهة مشكلات في الأجهزة أو التطبيقات', 'positive', NULL, 'no', 2, 5, 1, '2025-09-15 09:44:46', '2025-09-15 09:44:46'),
(14, 'أنظم ملفاتي في الحاسوب بشكل يسهل علي الرجوع إليها لاحقًا', 'positive', NULL, 'no', 2, 5, 1, '2025-09-15 09:45:02', '2025-09-15 09:45:02'),
(15, 'أرى أن المعلومات التي أجدها على الإنترنت موثوقة', 'negative', NULL, 'no', 2, 5, 1, '2025-09-15 09:45:17', '2025-09-15 09:45:17'),
(16, 'أستخدم أساليب بحث متقدمة للوصول إلى المعلومات بدقة', 'positive', NULL, 'no', 2, 5, 1, '2025-09-15 09:45:24', '2025-09-15 09:45:24'),
(17, 'أستخدم كلمات مرور قوية وأحدثها بانتظام', 'negative', NULL, 'no', 2, 7, 1, '2025-09-15 09:45:59', '2025-09-15 09:45:59'),
(18, 'أشعر أن مخاطر مشاركة البيانات الشخصية مبالغ فيها', 'negative', NULL, 'no', 2, 7, 1, '2025-09-15 09:46:09', '2025-09-15 09:46:09'),
(19, 'أستطيع التمييز بين المواقع والتطبيقات الآمنة وغير الآمنة', 'positive', NULL, 'no', 2, 7, 1, '2025-09-15 09:46:15', '2025-09-15 09:46:15'),
(20, 'أوظف الأدوات والتطبيقات التقنية لتطوير مشاريعي ومهامي المدرسية', 'positive', NULL, 'no', 2, 7, 1, '2025-09-15 09:46:43', '2025-09-15 09:46:43'),
(21, 'أستخدم المنصات المختلفة في الإنترنت لأتعلم أشياء جديدة', 'positive', NULL, 'no', 2, 7, 1, '2025-09-15 09:46:53', '2025-09-15 09:46:53'),
(22, 'أجد صعوبة في التكيف مع المستجدات التربوية سواء من داخل المدرسة أو من وزارة التعلم ورؤية المملكة', 'negative', NULL, 'no', 3, 9, 1, '2025-09-15 09:48:22', '2025-09-15 09:48:22'),
(23, 'بإمكاني التعامل مع المواقف بانفتاح وإيجابية', 'positive', NULL, 'no', 3, 9, 1, '2025-09-15 09:48:31', '2025-09-15 09:48:31'),
(24, 'ألتزم بتسليم واجباتي ومشاريعي في الوقت المحدد', 'positive', NULL, 'no', 3, 9, 1, '2025-09-15 09:48:53', '2025-09-15 09:48:53'),
(25, 'أتشتت عند تعدد المهام والواجبات المطلوبة مني', 'negative', NULL, 'no', 3, 9, 1, '2025-09-15 09:49:07', '2025-09-15 09:49:07'),
(26, 'ألتزم بالأهداف التي أضعها لنفسي حتى عند مواجهة الصعوبات', 'positive', NULL, 'no', 3, 9, 1, '2025-09-15 09:49:21', '2025-09-15 09:49:21'),
(27, 'تستهويني المشاركة في الأنشطة الصفية واللاصفية سواء داخل المدرسة أو خارجها', 'positive', NULL, 'no', 3, 11, 1, '2025-09-15 09:49:43', '2025-09-15 09:49:43'),
(28, 'أحب طرح أفكار وطرق جديدة لتنفيذ المهام والمشاريع', 'positive', NULL, 'no', 3, 11, 1, '2025-09-15 09:49:53', '2025-09-15 09:49:53'),
(29, 'احرص على تنظيم أعمالي يوميا بشكل مستمر', 'positive', NULL, 'no', 3, 12, 1, '2025-09-15 09:50:18', '2025-09-25 09:08:48'),
(30, 'التزم بتنفيذ المهام المطلوبة وفق الوقت الذي خططت له', 'positive', NULL, 'no', 3, 12, 1, '2025-09-15 09:50:22', '2025-09-25 09:10:04'),
(31, 'أحافظ على الاستفادة من الأوقات القصيرة (مثل أوقات الانتظار) لإنجاز أمور مفيدة', 'positive', NULL, 'no', 3, 12, 1, '2025-09-15 09:50:33', '2025-09-25 09:11:14'),
(32, 'أعبر عن أفكاري بوضوح ليسهل على زملائي فهمها', 'positive', NULL, 'no', 4, 13, 1, '2025-09-15 09:51:12', '2025-09-15 09:51:12'),
(33, 'بإمكاني تعديل أسلوب حديثي ليتناسب مع المستمعين', 'positive', NULL, 'no', 4, 13, 1, '2025-09-15 09:51:25', '2025-09-15 09:51:25'),
(34, 'أحفز زملائي على إنجاز المهام المشتركة بيننا', 'positive', NULL, 'no', 4, 14, 1, '2025-09-15 09:51:46', '2025-09-15 09:51:46'),
(35, 'أجد صعوبة في توزيع الأدوار وقيادة مجموعات الدراسة', 'negative', NULL, 'no', 4, 14, 1, '2025-09-15 09:51:56', '2025-09-15 09:51:56'),
(36, 'أقدر أهمية العمل الجماعي لإنجاز مشاريعنا المدرسية وغير المدرسية', 'positive', NULL, 'no', 4, 15, 1, '2025-09-15 09:52:13', '2025-09-15 09:52:13'),
(37, 'أتقبل آراء زملائي، حتى لو كانت مختلفة عن آرائي', 'positive', NULL, 'no', 4, 15, 1, '2025-09-15 09:52:20', '2025-09-15 09:52:20'),
(38, 'أفضل العمل بمفردي على المهام والواجبات حتى لو كانت تتطلب عملاً جماعيًّا', 'negative', NULL, 'no', 4, 15, 1, '2025-09-15 09:52:26', '2025-09-15 09:52:26'),
(39, 'أرى أن الاختلافات الاجتماعية بين زملائي تثريني وتوسع مداركي', 'positive', NULL, 'no', 4, 16, 1, '2025-09-15 09:52:55', '2025-09-15 09:52:55'),
(40, 'أحافظ على اكتساب المهارات التي تسهم في خدمة مجتمعي ووطني', 'positive', NULL, 'no', 4, 16, 1, '2025-09-15 09:53:00', '2025-09-25 09:16:57'),
(41, 'أميل إلى التركيز على اهدافي الشخصية دون النظر إلى الآخرين', 'negative', NULL, 'no', 4, 16, 1, '2025-09-15 09:53:09', '2025-09-25 09:16:09');

-- --------------------------------------------------------

--
-- Table structure for table `recommendations`
--

CREATE TABLE `recommendations` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `description` longtext DEFAULT NULL,
  `type` enum('general','assessment','category','practical') DEFAULT 'general',
  `sort` int(10) UNSIGNED DEFAULT NULL,
  `assessment_id` bigint(20) UNSIGNED DEFAULT NULL,
  `category_id` bigint(20) UNSIGNED DEFAULT NULL,
  `level_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `recommendations`
--

INSERT INTO `recommendations` (`id`, `description`, `type`, `sort`, `assessment_id`, `category_id`, `level_id`, `created_at`, `updated_at`) VALUES
(1, 'لدى الطالب محدودية في امتلاك مهارات المستقبل، حيث يواجه صعوبات واضحة في اكتساب مهارات المستقبل الأساسية وتوظيفها. كما يظهر محدودية في التكيف مع المستجدات، والتفكير التحليلي أو الإبداعي، وضعفًا في التفاعل الاجتماعي والرقمي، ويمكن له تنمية مهاراته من خلال العمل على المجالات التي يظهر قصورًا واضحًا فيها.', 'assessment', NULL, 1, NULL, 1, '2025-09-13 17:44:29', '2025-09-13 19:29:40'),
(2, 'يظهر الطالب محدودية في التحليل وحل المشكلات، ويميل إلى الاعتماد على حلول جاهزة بدلاً من توليد أفكار جديدة. يعاني من صعوبة في تقييم المعلومات نقديًا أو التمييز بين الحجج القوية والضعيفة؛ مما قد يقوده إلى اتخاذ قرارات متسرعة أو غير مدروسة.', 'category', NULL, 1, 1, 1, '2025-09-13 19:30:10', '2025-09-13 19:30:10'),
(3, 'يظهر الطالب ضعفًا في التعامل مع التقنية وإدارة البيانات والمعلومات، وقد يفتقر إلى الوعي بالاستخدام الآمن والمسؤول للتقنية. يقتصر توظيفه للأدوات الرقمية على الاستخدام الترفيهي أو البسيط، من دون استثمارها في التعلم أو الإنتاجية.', 'category', NULL, 1, 2, 1, '2025-09-13 19:30:20', '2025-09-13 19:30:20'),
(4, 'يظهر الطالب ضعفًا في المرونة والانضباط، وقد يفتقر إلى الدافعية الذاتية أو المبادرة في المواقف التعليمية. يتعامل مع التعلم المستمر كواجب أكثر منه فرصة للتطوير؛ مما يحدّ من استعداده لمتطلبات المستقبل.', 'category', NULL, 1, 3, 1, '2025-09-13 19:30:30', '2025-09-13 19:30:30'),
(5, 'يظهر الطالب صعوبة في التواصل الفعال أو التعبير الواضح عن الأفكار، كما يواجه تحديات في التعاون والعمل ضمن فريق. يميل إلى العزلة أو ضعف بناء العلاقات الإيجابية؛ مما يحدّ من ممارسته لأدوار قيادية.', 'category', NULL, 1, 4, 1, '2025-09-13 19:30:35', '2025-09-13 19:30:35'),
(6, 'تقديم برامج إرشادية وتدريبية مركزة لبناء المهارات الأساسية خطوة بخطوة.', 'practical', NULL, 1, NULL, 1, '2025-09-13 19:30:52', '2025-09-13 19:44:37'),
(7, 'تصميم أنشطة صفية ولا صفية تعزز التفكير النقدي والإبداعي (مثل حل مشكلات حياتية واقعية).', 'practical', NULL, 1, NULL, 1, '2025-09-13 19:31:03', '2025-09-13 19:42:47'),
(8, 'تهيئة بيئة رقمية آمنة للتدريب على استخدام التقنية.', 'practical', NULL, 1, NULL, 1, '2025-09-13 19:31:19', '2025-09-13 19:31:19'),
(9, 'يمتلك الطالب أساسيات مهارات المستقبل لكن بشكل متباين، أي أن بعض المجالات أقوى من الأخرى. يظهر استعدادًا للتطور لكنه يحتاج إلى تعزيز وصقل في عدة أبعاد. ويظهر هذا المستوى حاجة إلى تنمية المهارات لتصل إلى الهدف المنشود.', 'assessment', NULL, 1, NULL, 2, '2025-09-13 19:54:42', '2025-09-13 19:54:42'),
(10, 'يظهر الطالب قدرة متوسطة على التحليل وحل المشكلات الروتينية، لكنه قد يواجه صعوبة في التعامل مع المواقف المعقدة أو غير المألوفة. يستخدم التفكير النقدي أحيانًا، إلا أن عمقه وابتكاره ما زالا بحاجة إلى تعزيز.', 'category', NULL, 1, 1, 2, '2025-09-13 19:55:24', '2025-09-13 19:55:24'),
(11, 'يظهر الطالب قدرة على استخدام التقنية في بعض جوانب التعلم والإنتاجية، إلا أن ممارساته قد لا تكون دائمًا منظمة أو آمنة. لديه وعي أوَّلي بالمواطنة الرقمية، لكنه يحتاج إلى تعزيز مهارات الإدارة والتحليل الرقمي بشكل أعمق.', 'category', NULL, 1, 2, 2, '2025-09-13 19:55:35', '2025-09-13 19:56:07'),
(12, 'يظهر الطالب قدرًا معقولاً من الانضباط والقدرة على التكيف، إلا أن استجابته للتحديات قد تكون متذبذبة. يبادر أحيانًا، ويظهر اهتمامًا بالتعلم المستمر، لكنه يحتاج إلى المزيد من الالتزام والاتساق لبناء عادات شخصية قوية.', 'category', NULL, 1, 3, 2, '2025-09-13 19:55:51', '2025-09-13 19:55:51'),
(13, 'يظهر الطالب قدرة على التواصل والتعاون في مواقف مألوفة، إلا أن كفاءته قد تقل في البيئات الجديدة أو تحت الضغط. يشارك أحيانًا في العمل الجماعي، لكنه يحتاج إلى تطوير إستراتيجيات أعمق لبناء علاقات إيجابية وممارسة القيادة.', 'category', NULL, 1, 4, 2, '2025-09-13 19:56:23', '2025-09-13 19:56:23'),
(14, 'التركيز على تطوير نقاط القوة وتعزيز الجوانب الأضعف عبر أنشطة موجهة (مثل ورش التفكير التصميمي Design Thinking أو التدريب على العرض والإقناع).', 'practical', NULL, 1, NULL, 2, '2025-09-13 19:57:44', '2025-09-13 19:57:44'),
(15, 'توفير فرص للتعلم الذاتي عبر منصات رقمية مع متابعة وتغذية راجعة', 'practical', NULL, 1, NULL, 2, '2025-09-13 19:58:06', '2025-09-13 19:58:06'),
(16, 'إسناد أدوار قيادية صغيرة في الفرق الدراسية لتجريب القيادة التدريجية.', 'practical', NULL, 1, NULL, 2, '2025-09-13 19:58:16', '2025-09-13 19:58:16'),
(17, 'تشجيع الطالب على وضع خطة شخصية للتعلم المستمر وتنمية المهارات الرقمية.', 'practical', NULL, 1, NULL, 2, '2025-09-13 19:58:26', '2025-09-13 19:58:26'),
(18, 'يمتلك الطالب مستوى متقدمًا من مهارات المستقبل، ويظهر أنه قادر على التكيف مع متغيرات القرن 21 بكفاءة عالية. حيث يجمع بين التفكير النقدي والإبداعي، والمرونة الشخصية، والكفاءة الرقمية، والفاعلية الاجتماعية.', 'assessment', NULL, 1, NULL, 3, '2025-09-13 19:58:47', '2025-09-13 19:58:47'),
(19, 'يظهر الطالب تمكنًا في التحليل وحل المشكلات، حيث يوازن بين التفكير النقدي والإبداعي، ويتخذ قرارات رشيدة مبنية على شواهد. يتميز بالمرونة في مواجهة مواقف جديدة، وبقدرة على ابتكار حلول مبتكرة ومتنوعة.', 'category', NULL, 1, 1, 3, '2025-09-13 19:58:57', '2025-09-13 19:58:57'),
(20, 'يظهر الطالب تمكنًا في استخدام التقنية بكفاءة عالية، مع قدرة على إدارة البيانات والمعلومات بفاعلية. يطبق مبادئ المواطنة الرقمية، ويحرص على الاستخدام الآمن والأخلاقي للتقنية. يوظف الأدوات الرقمية بمرونة في التعلم والإنتاجية والابتكار.', 'category', NULL, 1, 2, 3, '2025-09-13 19:59:07', '2025-09-13 19:59:07'),
(21, 'يظهر الطالب مرونة عالية وانضباطًا ذاتيًا متميزًا، مع ميل واضح للمبادرة وتحمل المسؤولية. يتبنى التعلم المستمر كنهج دائم، ويسعى إلى تطوير ذاته باستمرار؛ مما يعكس نضجًا شخصيًا يجعله مؤهلًا للتفوق في بيئات متنوعة.', 'category', NULL, 1, 3, 3, '2025-09-13 19:59:16', '2025-09-13 19:59:16'),
(22, 'يظهر الطالب تمكنًا في التواصل الفعال والقدرة على الإقناع، ويتعاون بروح إيجابية ضمن الفريق. يتميز بقدرة على بناء علاقات داعمة ومثمرة، ويقود الآخرين بفاعلية؛ مما يعكس نضجًا اجتماعيًا يهيئه لأدوار قيادية مستقبلية.', 'category', NULL, 1, 4, 3, '2025-09-13 19:59:27', '2025-09-13 19:59:27'),
(23, 'توفير برامج إثرائية متقدمة (STEM، البحث العلمي، ريادة الأعمال).', 'practical', NULL, 1, NULL, 3, '2025-09-13 19:59:43', '2025-09-13 19:59:43'),
(24, 'تشجيعه على المشاركة في مسابقات محلية ودولية تعزز مهارات القيادة والإبداع.', 'practical', NULL, 1, NULL, 3, '2025-09-13 19:59:49', '2025-09-13 19:59:49'),
(25, 'تهيئة فرص للتطوع والمبادرات المجتمعية التي توظف التقنية لخدمة قضايا عامة.', 'practical', NULL, 1, NULL, 3, '2025-09-13 19:59:59', '2025-09-13 19:59:59'),
(26, 'توجيهه نحو بناء شبكة علاقات أكاديمية ومهنية أوسع لزيادة الأثر المستقبلي.', 'practical', NULL, 1, NULL, 3, '2025-09-13 20:00:08', '2025-09-13 20:00:08');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `assessments`
--
ALTER TABLE `assessments`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `categories`
--
ALTER TABLE `categories`
  ADD PRIMARY KEY (`id`),
  ADD KEY `categories_assessment_id_foreign` (`assessment_id`);

--
-- Indexes for table `options`
--
ALTER TABLE `options`
  ADD PRIMARY KEY (`id`),
  ADD KEY `options_category_id_foreign` (`category_id`),
  ADD KEY `options_assessment_id_foreign` (`assessment_id`);

--
-- Indexes for table `questions`
--
ALTER TABLE `questions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `questions_assessment_id_foreign` (`assessment_id`),
  ADD KEY `questions_category_id_foreign` (`category_id`),
  ADD KEY `questions_skill_id_foreign` (`skill_id`);

--
-- Indexes for table `recommendations`
--
ALTER TABLE `recommendations`
  ADD PRIMARY KEY (`id`),
  ADD KEY `recommendations_assessment_id_foreign` (`assessment_id`),
  ADD KEY `recommendations_level_id_foreign` (`level_id`),
  ADD KEY `recommendations_category_id_foreign` (`category_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `assessments`
--
ALTER TABLE `assessments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `categories`
--
ALTER TABLE `categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `options`
--
ALTER TABLE `options`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=11;

--
-- AUTO_INCREMENT for table `questions`
--
ALTER TABLE `questions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=42;

--
-- AUTO_INCREMENT for table `recommendations`
--
ALTER TABLE `recommendations`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=28;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `categories`
--
ALTER TABLE `categories`
  ADD CONSTRAINT `categories_assessment_id_foreign` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `options`
--
ALTER TABLE `options`
  ADD CONSTRAINT `options_assessment_id_foreign` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `options_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `questions`
--
ALTER TABLE `questions`
  ADD CONSTRAINT `questions_assessment_id_foreign` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `questions_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `questions_skill_id_foreign` FOREIGN KEY (`skill_id`) REFERENCES `skills` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `recommendations`
--
ALTER TABLE `recommendations`
  ADD CONSTRAINT `recommendations_assessment_id_foreign` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `recommendations_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `recommendations_level_id_foreign` FOREIGN KEY (`level_id`) REFERENCES `levels` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
