import { Platform } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PROTECTED_ROUTES, type NavMode, type RootStackParamList } from './types';
import { useAuth } from '../shared/store/useAuthStore';
import { can, canSeeApprovals, PERMS, canSeeCosting, canSeeReceivables } from '../shared/permissions';
import { glass } from '../shared/designSystem';
import { LandingScreen } from '../modules/landing/screens/LandingScreen';
import { SignInScreen } from '../modules/auth/screens/SignInScreen';
import { DashboardScreen } from '../modules/dashboard/screens/DashboardScreen';
import { ChangePasswordScreen } from '../modules/profile/screens/ChangePasswordScreen';
import { canEditBoq } from '../shared/permissions';
import { canSeeActivityLog } from '../modules/activity/activityApi';
import { canPayExpenses, canSeeExpenseReport } from '../modules/expense/expenseApi';
import { CHALLAN_VIEWERS } from './navItems';
import { RedirectToSignIn } from './RedirectToSignIn';
import { canPaySuppliers, canSeePayables } from '../modules/supplierPayment/supplierPaymentApi';
import { pageTitle } from '../shared/brand';
import { hasPayroll } from '../shared/permissions';
import { GPS_ROLES } from '../modules/team/access';
import { lazyScreen } from './lazyScreen';

// Everything but the first screens is fetched when opened (see lazyScreen).
const TeamScreen = lazyScreen(() => import('../modules/team/screens/TeamScreen'), 'TeamScreen');
const AddMemberScreen = lazyScreen(() => import('../modules/team/screens/AddMemberScreen'), 'AddMemberScreen');
const MemberDetailScreen = lazyScreen(() => import('../modules/team/screens/MemberDetailScreen'), 'MemberDetailScreen');
const GpsTrackingScreen = lazyScreen(() => import('../modules/team/screens/GpsTrackingScreen'), 'GpsTrackingScreen');
const RouteHistoryScreen = lazyScreen(() => import('../modules/attendance/screens/RouteHistoryScreen'), 'RouteHistoryScreen');
const ProjectsScreen = lazyScreen(() => import('../modules/project/screens/ProjectsScreen'), 'ProjectsScreen');
const ProjectFormScreen = lazyScreen(() => import('../modules/project/screens/ProjectFormScreen'), 'ProjectFormScreen');
const ProjectDetailScreen = lazyScreen(() => import('../modules/project/screens/ProjectDetailScreen'), 'ProjectDetailScreen');
const ProjectWorkspaceScreen = lazyScreen(() => import('../modules/project/screens/ProjectWorkspaceScreen'), 'ProjectWorkspaceScreen');
const ProjectReportsScreen = lazyScreen(() => import('../modules/project/screens/ProjectReportsScreen'), 'ProjectReportsScreen');
const ProjectTeamScreen = lazyScreen(() => import('../modules/project/screens/ProjectTeamScreen'), 'ProjectTeamScreen');
const SiteDetailScreen = lazyScreen(() => import('../modules/project/screens/SiteDetailScreen'), 'SiteDetailScreen');
const BoqsScreen = lazyScreen(() => import('../modules/project/screens/BoqsScreen'), 'BoqsScreen');
const BoqImportScreen = lazyScreen(() => import('../modules/project/screens/BoqImportScreen'), 'BoqImportScreen');
const RequisitionsScreen = lazyScreen(() => import('../modules/requisition/screens/RequisitionsScreen'), 'RequisitionsScreen');
const NewRequisitionScreen = lazyScreen(() => import('../modules/requisition/screens/NewRequisitionScreen'), 'NewRequisitionScreen');
const RequestMaterialsScreen = lazyScreen(() => import('../modules/requisition/screens/RequestMaterialsScreen'), 'RequestMaterialsScreen');
const RequisitionDetailScreen = lazyScreen(() => import('../modules/requisition/screens/RequisitionDetailScreen'), 'RequisitionDetailScreen');
const NotificationsScreen = lazyScreen(() => import('../modules/notification/screens/NotificationsScreen'), 'NotificationsScreen');
const RemindersScreen = lazyScreen(() => import('../modules/reminder/RemindersScreen'), 'RemindersScreen');
const ApprovalsScreen = lazyScreen(() => import('../modules/approval/screens/ApprovalsScreen'), 'ApprovalsScreen');
const ApprovalSettingsScreen = lazyScreen(() => import('../modules/approval/screens/ApprovalSettingsScreen'), 'ApprovalSettingsScreen');
const DelegationsScreen = lazyScreen(() => import('../modules/approval/screens/DelegationsScreen'), 'DelegationsScreen');
const VendorsScreen = lazyScreen(() => import('../modules/vendor/screens/VendorsScreen'), 'VendorsScreen');
const PurchaseOrdersScreen = lazyScreen(() => import('../modules/purchaseOrder/screens/PurchaseOrdersScreen'), 'PurchaseOrdersScreen');
const ProcurementDashboardScreen = lazyScreen(() => import('../modules/procurement/screens/ProcurementDashboardScreen'), 'ProcurementDashboardScreen');
const PendingQuantitiesScreen = lazyScreen(() => import('../modules/procurement/screens/PendingQuantitiesScreen'), 'PendingQuantitiesScreen');
const RfqsScreen = lazyScreen(() => import('../modules/procurement/screens/RfqsScreen'), 'RfqsScreen');
const NewRfqScreen = lazyScreen(() => import('../modules/procurement/screens/NewRfqScreen'), 'NewRfqScreen');
const RfqDetailScreen = lazyScreen(() => import('../modules/procurement/screens/RfqDetailScreen'), 'RfqDetailScreen');
const RfqComparisonScreen = lazyScreen(() => import('../modules/procurement/screens/RfqComparisonScreen'), 'RfqComparisonScreen');
const SelectionDetailScreen = lazyScreen(() => import('../modules/procurement/screens/SelectionDetailScreen'), 'SelectionDetailScreen');
const FollowUpsScreen = lazyScreen(() => import('../modules/procurement/screens/FollowUpsScreen'), 'FollowUpsScreen');
const SupplierInvoicesScreen = lazyScreen(() => import('../modules/procurement/screens/SupplierInvoicesScreen'), 'SupplierInvoicesScreen');
const SupplierPricesScreen = lazyScreen(() => import('../modules/supplierPrice/screens/SupplierPricesScreen'), 'SupplierPricesScreen');
const PurchasePlanScreen = lazyScreen(() => import('../modules/supplierPrice/screens/PurchasePlanScreen'), 'PurchasePlanScreen');
const SupplierInvoiceDetailScreen = lazyScreen(() => import('../modules/procurement/screens/SupplierInvoiceDetailScreen'), 'SupplierInvoiceDetailScreen');
const StoreScreen = lazyScreen(() => import('../modules/inventory/screens/StoreScreen'), 'StoreScreen');
const MaterialHistoryScreen = lazyScreen(() => import('../modules/inventory/screens/MaterialHistoryScreen'), 'MaterialHistoryScreen');
const MaterialTraceScreen = lazyScreen(() => import('../modules/inventory/screens/MaterialTraceScreen'), 'MaterialTraceScreen');
const ProjectFinanceScreen = lazyScreen(() => import('../modules/projectFinance/ProjectFinanceScreen'), 'ProjectFinanceScreen');
const SubcontractScreen = lazyScreen(() => import('../modules/subcontract/SubcontractScreen'), 'SubcontractScreen');
const SubcontractorDetailScreen = lazyScreen(() => import('../modules/subcontract/screens/SubcontractorDetailScreen'), 'SubcontractorDetailScreen');
const WorkOrderDetailScreen = lazyScreen(() => import('../modules/subcontract/screens/WorkOrderDetailScreen'), 'WorkOrderDetailScreen');
const CertificateDetailScreen = lazyScreen(() => import('../modules/subcontract/screens/CertificateDetailScreen'), 'CertificateDetailScreen');
const ProjectBillingScreen = lazyScreen(() => import('../modules/billing/ProjectBillingScreen'), 'ProjectBillingScreen');
const CommitmentsScreen = lazyScreen(() => import('../modules/commitments/CommitmentsScreen'), 'CommitmentsScreen');
const ProjectDocumentsScreen = lazyScreen(() => import('../modules/documents/ProjectDocumentsScreen'), 'ProjectDocumentsScreen');
const QuantityViewScreen = lazyScreen(() => import('../modules/project/screens/QuantityViewScreen'), 'QuantityViewScreen');
const HandoverAmcScreen = lazyScreen(() => import('../modules/service/screens/HandoverAmcScreen'), 'HandoverAmcScreen');
const TallyScreen = lazyScreen(() => import('../modules/tally/TallyScreen'), 'TallyScreen');
const NotesScreen = lazyScreen(() => import('../modules/receivables/NotesScreen'), 'NotesScreen');
const ClientReceiptsScreen = lazyScreen(() => import('../modules/receivables/ClientReceiptsScreen'), 'ClientReceiptsScreen');
const ClientLedgerScreen = lazyScreen(() => import('../modules/receivables/ClientLedgerScreen'), 'ClientLedgerScreen');
const MyExpensesScreen = lazyScreen(() => import('../modules/expense/screens/MyExpensesScreen'), 'MyExpensesScreen');
const ExpenseFormScreen = lazyScreen(() => import('../modules/expense/screens/ExpenseFormScreen'), 'ExpenseFormScreen');
const ExpensesToPayScreen = lazyScreen(() => import('../modules/expense/screens/ExpensesToPayScreen'), 'ExpensesToPayScreen');
const ExpenseReportScreen = lazyScreen(() => import('../modules/expense/screens/ExpenseReportScreen'), 'ExpenseReportScreen');
const ProjectMilestonesScreen = lazyScreen(() => import('../modules/project/screens/ProjectMilestonesScreen'), 'ProjectMilestonesScreen');
const CommissioningScreen = lazyScreen(() => import('../modules/commissioning/CommissioningScreen'), 'CommissioningScreen');
const ProjectActivityScreen = lazyScreen(() => import('../modules/activity/ProjectActivityScreen'), 'ProjectActivityScreen');
const ActivityLogScreen = lazyScreen(() => import('../modules/activity/ActivityLogScreen'), 'ActivityLogScreen');
const AttendanceReportScreen = lazyScreen(() => import('../modules/attendance/screens/AttendanceReportScreen'), 'AttendanceReportScreen');
const AttendanceCalendarScreen = lazyScreen(() => import('../modules/attendance/screens/AttendanceCalendarScreen'), 'AttendanceCalendarScreen');
const ExpenseCategoriesScreen = lazyScreen(() => import('../modules/expense/screens/ExpenseCategoriesScreen'), 'ExpenseCategoriesScreen');
const VoucherLedgerScreen = lazyScreen(() => import('../modules/expense/screens/VoucherLedgerScreen'), 'VoucherLedgerScreen');
const NewPurchaseOrderScreen = lazyScreen(() => import('../modules/purchaseOrder/screens/NewPurchaseOrderScreen'), 'NewPurchaseOrderScreen');
const PurchaseOrderDetailScreen = lazyScreen(() => import('../modules/purchaseOrder/screens/PurchaseOrderDetailScreen'), 'PurchaseOrderDetailScreen');
const ProjectLotsScreen = lazyScreen(() => import('../modules/purchaseOrder/screens/ProjectLotsScreen'), 'ProjectLotsScreen');
const LotDetailScreen = lazyScreen(() => import('../modules/receiving/screens/LotDetailScreen'), 'LotDetailScreen');
const MaterialStatusScreen = lazyScreen(() => import('../modules/receiving/screens/MaterialStatusScreen'), 'MaterialStatusScreen');
const LocalPurchasesScreen = lazyScreen(() => import('../modules/receiving/screens/LocalPurchasesScreen'), 'LocalPurchasesScreen');
const ProjectClosingScreen = lazyScreen(() => import('../modules/project/screens/ProjectClosingScreen'), 'ProjectClosingScreen');
const SiteVerificationScreen = lazyScreen(() => import('../modules/siteVerification/SiteVerificationScreen'), 'SiteVerificationScreen');
const LocalPurchaseDetailScreen = lazyScreen(() => import('../modules/localPurchase/screens/LocalPurchaseDetailScreen'), 'LocalPurchaseDetailScreen');
const AllLocalPurchasesScreen = lazyScreen(() => import('../modules/localPurchase/screens/AllLocalPurchasesScreen'), 'AllLocalPurchasesScreen');
const UsageScreen = lazyScreen(() => import('../modules/material/screens/UsageScreen'), 'UsageScreen');
const ProjectToolsScreen = lazyScreen(() => import('../modules/inventory/screens/ProjectToolsScreen'), 'ProjectToolsScreen');
const ResponsibleScreen = lazyScreen(() => import('../modules/settings/screens/ResponsibleScreen'), 'ResponsibleScreen');
const ProjectStoreScreen = lazyScreen(() => import('../modules/material/screens/ProjectStoreScreen'), 'ProjectStoreScreen');
const ReturnsScreen = lazyScreen(() => import('../modules/material/screens/ReturnsScreen'), 'ReturnsScreen');
const NewReturnScreen = lazyScreen(() => import('../modules/material/screens/NewReturnScreen'), 'NewReturnScreen');
const ReturnDetailScreen = lazyScreen(() => import('../modules/material/screens/ReturnDetailScreen'), 'ReturnDetailScreen');
const StockCountScreen = lazyScreen(() => import('../modules/material/screens/StockCountScreen'), 'StockCountScreen');
const OverviewScreen = lazyScreen(() => import('../modules/dashboard/screens/OverviewScreen'), 'OverviewScreen');
const OutboxScreen = lazyScreen(() => import('../modules/profile/OutboxScreen'), 'OutboxScreen');
const AttendanceScreen = lazyScreen(() => import('../modules/attendance/screens/AttendanceScreen'), 'AttendanceScreen');
const TeamAttendanceScreen = lazyScreen(() => import('../modules/attendance/screens/TeamAttendanceScreen'), 'TeamAttendanceScreen');
const PayrollScreen = lazyScreen(() => import('../modules/payroll/screens/PayrollScreen'), 'PayrollScreen');
const PayrollRunScreen = lazyScreen(() => import('../modules/payroll/screens/PayrollRunScreen'), 'PayrollRunScreen');
const PayrollPeopleScreen = lazyScreen(() => import('../modules/payroll/screens/PayrollPeopleScreen'), 'PayrollPeopleScreen');
const MyPayslipsScreen = lazyScreen(() => import('../modules/payroll/screens/MyPayslipsScreen'), 'MyPayslipsScreen');
const InvoicesScreen = lazyScreen(() => import('../modules/invoice/screens/InvoicesScreen'), 'InvoicesScreen');
const InvoiceFormScreen = lazyScreen(() => import('../modules/invoice/screens/InvoiceFormScreen'), 'InvoiceFormScreen');
const InvoiceDetailScreen = lazyScreen(() => import('../modules/invoice/screens/InvoiceDetailScreen'), 'InvoiceDetailScreen');
const CostingScreen = lazyScreen(() => import('../modules/costing/CostingScreen'), 'CostingScreen');
const ProjectCostScreen = lazyScreen(() => import('../modules/costing/ProjectCostScreen'), 'ProjectCostScreen');
const CostLedgerScreen = lazyScreen(() => import('../modules/costing/CostLedgerScreen'), 'CostLedgerScreen');
const ServiceScreen = lazyScreen(() => import('../modules/service/screens/ServiceScreen'), 'ServiceScreen');
const NewTicketScreen = lazyScreen(() => import('../modules/service/screens/NewTicketScreen'), 'NewTicketScreen');
const TicketDetailScreen = lazyScreen(() => import('../modules/service/screens/TicketDetailScreen'), 'TicketDetailScreen');
const AssetsScreen = lazyScreen(() => import('../modules/service/screens/AssetsScreen'), 'AssetsScreen');
const CustomersScreen = lazyScreen(() => import('../modules/service/screens/CustomersScreen'), 'CustomersScreen');
const SalesScreen = lazyScreen(() => import('../modules/sales/screens/SalesScreen'), 'SalesScreen');
const NewLeadScreen = lazyScreen(() => import('../modules/sales/screens/NewLeadScreen'), 'NewLeadScreen');
const LeadDetailScreen = lazyScreen(() => import('../modules/sales/screens/LeadDetailScreen'), 'LeadDetailScreen');
const QuoteFormScreen = lazyScreen(() => import('../modules/sales/screens/QuoteFormScreen'), 'QuoteFormScreen');
const MaterialReceivedScreen = lazyScreen(() => import('../modules/deliveryChallan/screens/MaterialReceivedScreen'), 'MaterialReceivedScreen');
const ChallanImportScreen = lazyScreen(() => import('../modules/deliveryChallan/screens/ChallanImportScreen'), 'ChallanImportScreen');
const MrImportScreen = lazyScreen(() => import('../modules/requisition/screens/MrImportScreen'), 'MrImportScreen');
const ChallansScreen = lazyScreen(() => import('../modules/deliveryChallan/screens/ChallansScreen'), 'ChallansScreen');
const ChallanDetailScreen = lazyScreen(() => import('../modules/deliveryChallan/screens/ChallanDetailScreen'), 'ChallanDetailScreen');
const PayablesScreen = lazyScreen(() => import('../modules/supplierPayment/screens/PayablesScreen'), 'PayablesScreen');
const SupplierPaymentsScreen = lazyScreen(() => import('../modules/supplierPayment/screens/SupplierPaymentsScreen'), 'SupplierPaymentsScreen');
const SupplierPaymentFormScreen = lazyScreen(() => import('../modules/supplierPayment/screens/SupplierPaymentFormScreen'), 'SupplierPaymentFormScreen');
const SupplierPaymentDetailScreen = lazyScreen(() => import('../modules/supplierPayment/screens/SupplierPaymentDetailScreen'), 'SupplierPaymentDetailScreen');
const SupplierLedgerScreen = lazyScreen(() => import('../modules/supplierPayment/screens/SupplierLedgerScreen'), 'SupplierLedgerScreen');
const VendorDetailScreen = lazyScreen(() => import('../modules/vendor/screens/VendorDetailScreen'), 'VendorDetailScreen');
const VendorRankingScreen = lazyScreen(() => import('../modules/vendor/screens/VendorRankingScreen'), 'VendorRankingScreen');
const SettingsScreen = lazyScreen(() => import('../modules/settings/screens/SettingsScreen'), 'SettingsScreen');
const UnitsScreen = lazyScreen(() => import('../modules/settings/screens/UnitsScreen'), 'UnitsScreen');
const ClientsScreen = lazyScreen(() => import('../modules/client/screens/ClientsScreen'), 'ClientsScreen');
const ClientFormScreen = lazyScreen(() => import('../modules/client/screens/ClientFormScreen'), 'ClientFormScreen');

const Stack = createNativeStackNavigator<RootStackParamList>();
const screenOptions = { headerShown: false, contentStyle: { backgroundColor: glass.canvas } };
const glassOptions = { headerShown: false, contentStyle: { backgroundColor: 'transparent' } };

// Signed out: landing (web only) -> sign in / sign up. Any /app/... link redirects to sign in.
// Signed in with a temporary password: only "Set your password".
// Signed in: the app; screens the user has no permission for are not registered at all.
export function RootNavigator({ showLanding = Platform.OS === 'web', transparent = false }: { showLanding?: boolean; transparent?: boolean }) {
  const { isSignedIn, user, organization, notice } = useAuth(); // notice: signed out without asking, so the sign-in page explains why

  if (isSignedIn && user?.mustChangePassword) {
    return (
      <Stack.Navigator screenOptions={screenOptions}>
        <Stack.Screen name="SetPassword" component={ChangePasswordScreen} options={{ title: pageTitle('Set your password') }} />
      </Stack.Navigator>
    );
  }

  if (isSignedIn) {
    const manageTeam = can(user, PERMS.TEAM_MANAGE);
    const manageProjects = can(user, PERMS.PROJECT_MANAGE);
    const editBoq = canEditBoq(user);
    const payroll = can(user, PERMS.PAYROLL_MANAGE) && hasPayroll(organization);
    return (
      <Stack.Navigator initialRouteName="Dashboard" screenOptions={transparent ? glassOptions : screenOptions}>
        <Stack.Screen name="Dashboard" component={DashboardScreen} options={{ title: pageTitle('Dashboard') }} />
        {(manageTeam || can(user, PERMS.TEAM_VIEW)) && <Stack.Screen name="Team" component={TeamScreen} options={{ title: pageTitle('Team') }} />}
        {manageTeam && <Stack.Screen name="AddMember" component={AddMemberScreen} options={{ title: pageTitle('Add member') }} />}
        {manageTeam && <Stack.Screen name="MemberDetail" component={MemberDetailScreen} options={{ title: pageTitle('Team member') }} />}
        {GPS_ROLES.includes(user?.role ?? '') && <Stack.Screen name="RouteHistory" component={RouteHistoryScreen} options={{ title: pageTitle('Route history') }} />}
          {GPS_ROLES.includes(user?.role ?? '') && <Stack.Screen name="GpsTracking" component={GpsTrackingScreen} options={{ title: pageTitle('GPS tracking') }} />}
        <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} options={{ title: pageTitle('Change password') }} />
        <Stack.Screen name="Projects" component={ProjectsScreen} options={{ title: pageTitle('Projects') }} />
        {manageProjects && <Stack.Screen name="NewProject" component={ProjectFormScreen} options={{ title: pageTitle('New project') }} />}
        {manageProjects && <Stack.Screen name="Clients" component={ClientsScreen} options={{ title: pageTitle('Clients') }} />}
        {manageProjects && <Stack.Screen name="ClientForm" component={ClientFormScreen} options={{ title: pageTitle('Client') }} />}
        <Stack.Screen name="ProjectDetail" component={ProjectDetailScreen} options={{ title: pageTitle('Project') }} />
        <Stack.Screen name="ProjectWorkspace" component={ProjectWorkspaceScreen} options={{ title: pageTitle('Project overview') }} />
        <Stack.Screen name="ProjectReports" component={ProjectReportsScreen} options={{ title: pageTitle('Project reports') }} />
        {manageProjects && <Stack.Screen name="EditProject" component={ProjectFormScreen} options={{ title: pageTitle('Edit project') }} />}
        {manageProjects && <Stack.Screen name="ProjectTeam" component={ProjectTeamScreen} options={{ title: pageTitle('Project team') }} />}
        <Stack.Screen name="SiteDetail" component={SiteDetailScreen} options={{ title: pageTitle('Site') }} />
        <Stack.Screen name="Boqs" component={BoqsScreen} options={{ title: pageTitle('BOQ') }} />
        {editBoq && <Stack.Screen name="BoqImport" component={BoqImportScreen} options={{ title: pageTitle('Import BOQ') }} />}
        <Stack.Screen name="Requisitions" component={RequisitionsScreen} options={{ title: pageTitle('Material requests') }} />
        {can(user, PERMS.REQUISITION_CREATE) && <Stack.Screen name="NewRequisition" component={NewRequisitionScreen} options={{ title: pageTitle('New material request') }} />}
        {can(user, PERMS.REQUISITION_CREATE) && <Stack.Screen name="RequestMaterials" component={RequestMaterialsScreen} options={{ title: pageTitle('Request materials') }} />}
        <Stack.Screen name="RequisitionDetail" component={RequisitionDetailScreen} options={{ title: pageTitle('Material request') }} />
        {[PERMS.RECEIVING_RECORD, PERMS.STORE_MANAGE, PERMS.PROJECT_MANAGE].some((p) => can(user, p)) && <Stack.Screen name="MaterialReceived" component={MaterialReceivedScreen} options={{ title: pageTitle('Material received') }} />}
        {[PERMS.RECEIVING_RECORD, PERMS.STORE_MANAGE, PERMS.PROJECT_MANAGE].some((p) => can(user, p)) && <Stack.Screen name="ChallanImport" component={ChallanImportScreen} options={{ title: pageTitle('Supplier challan from Excel') }} />}
        {can(user, PERMS.REQUISITION_CREATE) && <Stack.Screen name="MrImport" component={MrImportScreen} options={{ title: pageTitle('Material request from Excel') }} />}
        {CHALLAN_VIEWERS.some((p) => can(user, p)) && <Stack.Screen name="Challans" component={ChallansScreen} options={{ title: pageTitle('Delivery challans') }} />}
        <Stack.Screen name="ChallanDetail" component={ChallanDetailScreen} options={{ title: pageTitle('Delivery challan') }} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: pageTitle('Notifications') }} />
        <Stack.Screen name="Reminders" component={RemindersScreen} options={{ title: pageTitle('Reminders') }} />
        {canSeeApprovals(user) && <Stack.Screen name="Approvals" component={ApprovalsScreen} options={{ title: pageTitle('My approvals') }} />}
        {canSeeApprovals(user) && <Stack.Screen name="Delegations" component={DelegationsScreen} options={{ title: pageTitle('Delegate approvals') }} />}
        {can(user, PERMS.APPROVAL_MANAGE) && <Stack.Screen name="ApprovalSettings" component={ApprovalSettingsScreen} options={{ title: pageTitle('Approval settings') }} />}
        <Stack.Screen name="ProjectLots" component={ProjectLotsScreen} options={{ title: pageTitle('Deliveries') }} />
        <Stack.Screen name="LotDetail" component={LotDetailScreen} options={{ title: pageTitle('Lot') }} />
        <Stack.Screen name="ProjectTools" component={ProjectToolsScreen} options={{ title: pageTitle('Tools') }} />
        <Stack.Screen name="Responsible" component={ResponsibleScreen} options={{ title: pageTitle('Who Is Responsible') }} />
        <Stack.Screen name="ProjectStore" component={ProjectStoreScreen} options={{ title: pageTitle('Project Store') }} />
        <Stack.Screen name="MaterialStatus" component={MaterialStatusScreen} options={{ title: pageTitle('Material status') }} />
        <Stack.Screen name="LocalPurchases" component={LocalPurchasesScreen} options={{ title: pageTitle('Local purchase') }} />
        <Stack.Screen name="ProjectClosing" component={ProjectClosingScreen} options={{ title: pageTitle('Closing check') }} />
        <Stack.Screen name="SiteVerification" component={SiteVerificationScreen} options={{ title: pageTitle('Site verification') }} />
        <Stack.Screen name="LocalPurchaseDetail" component={LocalPurchaseDetailScreen} options={{ title: pageTitle('Local purchase') }} />
        <Stack.Screen name="AllLocalPurchases" component={AllLocalPurchasesScreen} options={{ title: pageTitle('Local purchases') }} />
        <Stack.Screen name="Usage" component={UsageScreen} options={{ title: pageTitle('Installation log') }} />
        <Stack.Screen name="Returns" component={ReturnsScreen} options={{ title: pageTitle('Returns') }} />
        <Stack.Screen name="ProjectReturns" component={ReturnsScreen} options={{ title: pageTitle('Returns') }} />
        <Stack.Screen name="NewReturn" component={NewReturnScreen} options={{ title: pageTitle('Send material back') }} />
        <Stack.Screen name="ReturnDetail" component={ReturnDetailScreen} options={{ title: pageTitle('Return') }} />
        <Stack.Screen name="StockCount" component={StockCountScreen} options={{ title: pageTitle('Stock count') }} />
        <Stack.Screen name="Outbox" component={OutboxScreen} options={{ title: pageTitle('Saved on this device') }} />
        {can(user, PERMS.ATTENDANCE_SELF) && <Stack.Screen name="Attendance" component={AttendanceScreen} options={{ title: pageTitle('Attendance') }} />}
        {(can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT)) && <Stack.Screen name="Invoices" component={InvoicesScreen} options={{ title: pageTitle('Invoices') }} />}
        {(can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT)) && <Stack.Screen name="InvoiceForm" component={InvoiceFormScreen} options={{ title: pageTitle('Invoice') }} />}
        {(can(user, PERMS.INVOICE_CREATE) || can(user, PERMS.INVOICE_EDIT)) && <Stack.Screen name="InvoiceDetail" component={InvoiceDetailScreen} options={{ title: pageTitle('Invoice') }} />}
        {canSeeCosting(user) && <Stack.Screen name="Costing" component={CostingScreen} options={{ title: pageTitle('Project costing') }} />}
        {/* A project manager with finance access on one project opens its costing from the workspace; the server refuses the others. */}
        {(canSeeCosting(user) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="ProjectCost" component={ProjectCostScreen} options={{ title: pageTitle('Costing') }} />}
        {canSeeCosting(user) && <Stack.Screen name="ProjectCostLedger" component={CostLedgerScreen} options={{ title: pageTitle('Cost statement') }} />}
        <Stack.Screen name="Service" component={ServiceScreen} options={{ title: pageTitle('Service') }} />
        <Stack.Screen name="TicketDetail" component={TicketDetailScreen} options={{ title: pageTitle('Service job') }} />
        {can(user, PERMS.SERVICE_MANAGE) && <Stack.Screen name="NewTicket" component={NewTicketScreen} options={{ title: pageTitle('New complaint') }} />}
        {can(user, PERMS.SERVICE_MANAGE) && <Stack.Screen name="ServiceAssets" component={AssetsScreen} options={{ title: pageTitle('Equipment') }} />}
        {[PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.PROJECT_MANAGE, PERMS.PROJECT_VIEW, PERMS.SALES_MANAGE].some((p) => can(user, p)) && <Stack.Screen name="Customers" component={CustomersScreen} options={{ title: pageTitle('Customers') }} />}
        {can(user, PERMS.SALES_MANAGE) && <Stack.Screen name="Sales" component={SalesScreen} options={{ title: pageTitle('Sales') }} />}
        {can(user, PERMS.SALES_MANAGE) && <Stack.Screen name="NewLead" component={NewLeadScreen} options={{ title: pageTitle('New enquiry') }} />}
        {can(user, PERMS.SALES_MANAGE) && <Stack.Screen name="LeadDetail" component={LeadDetailScreen} options={{ title: pageTitle('Enquiry') }} />}
        {can(user, PERMS.SALES_MANAGE) && <Stack.Screen name="QuoteForm" component={QuoteFormScreen} options={{ title: pageTitle('Quotation') }} />}
        {hasPayroll(organization) && <Stack.Screen name="Payslips" component={MyPayslipsScreen} options={{ title: pageTitle('My payslips') }} />}
        {payroll && <Stack.Screen name="Payroll" component={PayrollScreen} options={{ title: pageTitle('Payroll') }} />}
        {payroll && <Stack.Screen name="PayrollRun" component={PayrollRunScreen} options={{ title: pageTitle('Payroll') }} />}
        {payroll && <Stack.Screen name="PayrollPeople" component={PayrollPeopleScreen} options={{ title: pageTitle('Pay rates') }} />}
        {can(user, PERMS.ATTENDANCE_VIEW) && <Stack.Screen name="TeamAttendance" component={TeamAttendanceScreen} options={{ title: pageTitle('Team attendance') }} />}
        <Stack.Screen name="AttendanceCalendar" component={AttendanceCalendarScreen} options={{ title: pageTitle('Attendance calendar') }} />
        {can(user, PERMS.ATTENDANCE_VIEW) && <Stack.Screen name="AttendanceReport" component={AttendanceReportScreen} options={{ title: pageTitle('Attendance report') }} />}
        <Stack.Screen name="ProjectMilestones" component={ProjectMilestonesScreen} options={{ title: pageTitle('Schedule') }} />
        <Stack.Screen name="ProjectCommissioning" component={CommissioningScreen} options={{ title: pageTitle('Testing and commissioning') }} />
        <Stack.Screen name="ProjectActivity" component={ProjectActivityScreen} options={{ title: pageTitle('Project activity') }} />
        {canSeeActivityLog(user) && <Stack.Screen name="ActivityLog" component={ActivityLogScreen} options={{ title: pageTitle('Activity log') }} />}
        {can(user, PERMS.PROJECT_MANAGE) && <Stack.Screen name="Overview" component={OverviewScreen} options={{ title: pageTitle('Business overview') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="Vendors" component={VendorsScreen} options={{ title: pageTitle('Suppliers') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="VendorDetail" component={VendorDetailScreen} options={{ title: pageTitle('Supplier') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="VendorRanking" component={VendorRankingScreen} options={{ title: pageTitle('Supplier performance') }} />}
        {canSeePayables(user) && <Stack.Screen name="Payables" component={PayablesScreen} options={{ title: pageTitle('Money To Pay') }} />}
        {canSeePayables(user) && <Stack.Screen name="SupplierPayments" component={SupplierPaymentsScreen} options={{ title: pageTitle('Supplier payments') }} />}
        {canSeePayables(user) && <Stack.Screen name="SupplierPaymentDetail" component={SupplierPaymentDetailScreen} options={{ title: pageTitle('Supplier payment') }} />}
        {canSeePayables(user) && <Stack.Screen name="SupplierLedger" component={SupplierLedgerScreen} options={{ title: pageTitle('Supplier ledger') }} />}
        {canPaySuppliers(user) && <Stack.Screen name="SupplierPaymentForm" component={SupplierPaymentFormScreen} options={{ title: pageTitle('Supplier payment') }} />}
        {(can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="PurchaseOrders" component={PurchaseOrdersScreen} options={{ title: pageTitle('Purchase orders') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="NewPurchaseOrder" component={NewPurchaseOrderScreen} options={{ title: pageTitle('New purchase order') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="PurchaseOrderDetail" component={PurchaseOrderDetailScreen} options={{ title: pageTitle('Purchase order') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="Procurement" component={ProcurementDashboardScreen} options={{ title: pageTitle('Purchase') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="PendingQuantities" component={PendingQuantitiesScreen} options={{ title: pageTitle('Pending quantities') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="Rfqs" component={RfqsScreen} options={{ title: pageTitle('Quotes') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="NewRfq" component={NewRfqScreen} options={{ title: pageTitle('Ask Price') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="RfqDetail" component={RfqDetailScreen} options={{ title: pageTitle('Quote') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="RfqComparison" component={RfqComparisonScreen} options={{ title: pageTitle('Compare Prices') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="SelectionDetail" component={SelectionDetailScreen} options={{ title: pageTitle('Supplier selection') }} />}
        {can(user, PERMS.PURCHASE_MANAGE) && <Stack.Screen name="FollowUps" component={FollowUpsScreen} options={{ title: pageTitle('Pending deliveries') }} />}
        {(can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.SUPPLIER_INVOICE_VERIFY)) && <Stack.Screen name="SupplierInvoices" component={SupplierInvoicesScreen} options={{ title: pageTitle('Supplier invoices') }} />}
        {[PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY].some((p) => can(user, p)) && <Stack.Screen name="SupplierPrices" component={SupplierPricesScreen} options={{ title: pageTitle('Supplier price comparison') }} />}
        {([PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.APPROVAL_ACT].some((p) => can(user, p))) && <Stack.Screen name="PurchasePlan" component={PurchasePlanScreen} options={{ title: pageTitle('Purchase plan') }} />}
        {[PERMS.PROJECT_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && <Stack.Screen name="Subcontract" component={SubcontractScreen} options={{ title: pageTitle('Subcontractors') }} />}
        {[PERMS.PROJECT_MANAGE, PERMS.PURCHASE_MANAGE, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.RECEIVING_RECORD, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && (
          <>
            <Stack.Screen name="SubcontractorDetail" component={SubcontractorDetailScreen} options={{ title: pageTitle('Subcontractor') }} />
            <Stack.Screen name="SubcontractWorkOrder" component={WorkOrderDetailScreen} options={{ title: pageTitle('Work order') }} />
            <Stack.Screen name="SubcontractCertificate" component={CertificateDetailScreen} options={{ title: pageTitle('Certificate') }} />
          </>
        )}
        {(can(user, PERMS.INVOICE_EDIT) || can(user, PERMS.SUPPLIER_INVOICE_VERIFY)) && <Stack.Screen name="Tally" component={TallyScreen} options={{ title: pageTitle('Tally export') }} />}
        {[PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.SUPPLIER_INVOICE_VERIFY, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && <Stack.Screen name="Notes" component={NotesScreen} options={{ title: pageTitle('Credit & debit notes') }} />}
        {canSeeReceivables(user) && <Stack.Screen name="ClientReceipts" component={ClientReceiptsScreen} options={{ title: pageTitle('Client receipts') }} />}
        {canSeeReceivables(user) && <Stack.Screen name="ClientLedger" component={ClientLedgerScreen} options={{ title: pageTitle('Client ledger') }} />}
        <Stack.Screen name="MyExpenses" component={MyExpensesScreen} options={{ title: pageTitle('My expenses') }} />
        <Stack.Screen name="NewExpense" component={ExpenseFormScreen} options={{ title: pageTitle('New expense') }} />
        <Stack.Screen name="ExpenseForm" component={ExpenseFormScreen} options={{ title: pageTitle('Expense') }} />
        {canPayExpenses(user) && <Stack.Screen name="ExpensesToPay" component={ExpensesToPayScreen} options={{ title: pageTitle('Expenses to pay') }} />}
        {canSeeExpenseReport(user) && <Stack.Screen name="ExpenseReport" component={ExpenseReportScreen} options={{ title: pageTitle('Expense report') }} />}
        <Stack.Screen name="Vouchers" component={VoucherLedgerScreen} options={{ title: pageTitle('Vouchers') }} />
        {can(user, PERMS.SETTINGS_MANAGE) && <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: pageTitle('Settings') }} />}
        <Stack.Screen name="Units" component={UnitsScreen} options={{ title: pageTitle('Unit management') }} />
        {can(user, PERMS.SETTINGS_MANAGE) && <Stack.Screen name="ExpenseCategories" component={ExpenseCategoriesScreen} options={{ title: pageTitle('Expense categories') }} />}
        <Stack.Screen name="ProjectDocuments" component={ProjectDocumentsScreen} options={{ title: pageTitle('Project documents') }} />
        <Stack.Screen name="ProjectQuantities" component={QuantityViewScreen} options={{ title: pageTitle('Quantities') }} />
        {[PERMS.PROJECT_MANAGE, PERMS.SERVICE_MANAGE, PERMS.SERVICE_VIEW, PERMS.PROJECT_VIEW, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && <Stack.Screen name="HandoverAmc" component={HandoverAmcScreen} options={{ title: pageTitle('Handover & AMC') }} />}
        {[PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE, PERMS.REPORTS_VIEW].some((p) => can(user, p)) && <Stack.Screen name="Commitments" component={CommitmentsScreen} options={{ title: pageTitle('Retention & guarantees') }} />}
        {[PERMS.INVOICE_CREATE, PERMS.INVOICE_EDIT, PERMS.PROJECT_MANAGE, PERMS.RECEIVING_RECORD].some((p) => can(user, p)) && <Stack.Screen name="ProjectBilling" component={ProjectBillingScreen} options={{ title: pageTitle('Client billing') }} />}
        {canSeeCosting(user) && (can(user, PERMS.PROJECT_MANAGE) || can(user, PERMS.REPORTS_VIEW)) && <Stack.Screen name="ProjectFinance" component={ProjectFinanceScreen} options={{ title: pageTitle('Estimate & profit') }} />}
        {(can(user, PERMS.STORE_MANAGE) || can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="Store" component={StoreScreen} options={{ title: pageTitle('Store') }} />}
        {(can(user, PERMS.STORE_MANAGE) || can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="MaterialHistory" component={MaterialHistoryScreen} options={{ title: pageTitle('Product history') }} />}
        {(can(user, PERMS.STORE_MANAGE) || can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.PROJECT_MANAGE)) && <Stack.Screen name="MaterialTrace" component={MaterialTraceScreen} options={{ title: pageTitle('Traceability') }} />}
        {(can(user, PERMS.PURCHASE_MANAGE) || can(user, PERMS.SUPPLIER_INVOICE_VERIFY)) && <Stack.Screen name="SupplierInvoiceDetail" component={SupplierInvoiceDetailScreen} options={{ title: pageTitle('Supplier invoice') }} />}
      </Stack.Navigator>
    );
  }

  return (
    <Stack.Navigator initialRouteName={showLanding && !notice ? 'Landing' : 'SignIn'} screenOptions={screenOptions}>
      {showLanding && <Stack.Screen name="Landing" component={LandingScreen} options={{ title: pageTitle('HVAC project management') }} />}
      <Stack.Screen name="SignIn" component={SignInScreen} options={{ title: pageTitle('Sign in') }} />
      {PROTECTED_ROUTES.map((name) => (
        <Stack.Screen key={name} name={name} component={RedirectToSignIn} />
      ))}
    </Stack.Navigator>
  );
}

// Which set of screens applies. The navigation container is re-created when this
// changes, so signing in, signing out or setting a password always starts clean.
export function navMode(isSignedIn: boolean, mustChangePassword?: boolean): NavMode {
  if (!isSignedIn) return 'signedOut';
  return mustChangePassword ? 'setPassword' : 'app';
}
