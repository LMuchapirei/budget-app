import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import {
  View,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView, SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  Fraunces_300Light,
  Fraunces_400Regular,
  Fraunces_400Regular_Italic,
  Fraunces_500Medium,
} from '@expo-google-fonts/fraunces';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from '@expo-google-fonts/inter';
import {
  Jost_300Light,
  Jost_400Regular,
  Jost_400Regular_Italic,
  Jost_500Medium,
  Jost_600SemiBold,
} from '@expo-google-fonts/jost';
import {
  PlayfairDisplay_400Regular,
  PlayfairDisplay_400Regular_Italic,
  PlayfairDisplay_500Medium,
} from '@expo-google-fonts/playfair-display';
import {
  DMSerifDisplay_400Regular,
  DMSerifDisplay_400Regular_Italic,
} from '@expo-google-fonts/dm-serif-display';
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
} from '@expo-google-fonts/dm-sans';
import { Plus } from 'lucide-react-native';

import { ThemeProvider, useTheme } from './context/ThemeContext';
import { BudgetProvider, useBudget } from './context/BudgetContext';
import type { Transaction, TxType, ViewTab } from './types';

import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { ReportsSwitch } from './components/ReportsSwitch';
import { BillsScreen } from './screens/BillsScreen';
import { ClassicBillsScreen } from './screens/classic/ClassicBillsScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { ProjectionsScreen } from './screens/ProjectionsScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TransactionForm } from './components/forms/TransactionForm';
import { TransferForm } from './components/forms/TransferForm';
import { ImportPaymentsSheet } from './components/forms/ImportPaymentsSheet';
import { QuickAddSheet, type EntryDraft } from './components/forms/QuickAddSheet';
import { SavedToast } from './components/SavedToast';
import { BillToast, type BillNotice } from './components/BillToast';
import { QuickActionsSheet } from './components/forms/QuickActionsSheet';
import { LockScreen } from './components/LockScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { ReloadContext } from './context/ReloadContext';
import { OnboardingProvider } from './context/OnboardingContext';
import { storage } from './services/storage';
import { useSharedText } from './components/sharing/useSharedText';
import { useOpenedUpdate } from './components/sharing/useOpenedUpdate';
import { SheetModal } from './components/ui/SheetModal';

function Layout() {
  const { colors, theme, navStyle, look } = useTheme();
  const { loading, transactions } = useBudget();
  const { isLocked } = useLock();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [view, setView] = useState<ViewTab>('dashboard');
  const scrollRef = useRef<ScrollView>(null);
  const bottomNav = navStyle === 'bottom';
  // The modern bottom bar has the add button in it. Everywhere else it floats.
  const floatingAdd = !(bottomNav && look === 'modern');
  const toastBottom = !floatingAdd ? 16 : bottomNav ? 92 : 104;
  // The bottom bar can be tapped from far down a page, so start each page at the top.
  useEffect(() => {
    if (bottomNav) scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [view]);

  const [showForm, setShowForm] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickAddType, setQuickAddType] = useState<TxType>('expense');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [billNotice, setBillNotice] = useState<BillNotice | null>(null);
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editingTransferPairId, setEditingTransferPairId] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState<string | null>(null);
  const [showQuickActions, setShowQuickActions] = useState(false);
  const [entryDraft, setEntryDraft] = useState<EntryDraft | null>(null);

  // `undefined` while we're hydrating; null = never onboarded; ISO timestamp = onboarded.
  // `forceOnboarding` is set from Settings to replay the intro after the user is onboarded.
  const [onboardedAt, setOnboardedAt] = useState<string | null | undefined>(undefined);
  const [forceOnboarding, setForceOnboarding] = useState(false);

  useEffect(() => {
    storage
      .getOnboardedAt()
      .then((value) => setOnboardedAt(value))
      .catch(() => setOnboardedAt(null));
  }, []);

  const completeOnboarding = async () => {
    const now = new Date().toISOString();
    try {
      await storage.setOnboardedAt(now);
    } catch {
      // Even if persistence fails, advance the user out of the intro.
    }
    setOnboardedAt(now);
    setForceOnboarding(false);
  };

  const replayOnboarding = () => setForceOnboarding(true);
  const showingOnboarding = forceOnboarding || onboardedAt === null;

  // An opened update waits for any form in progress to be closed first.
  const { update, clearUpdate } = useOpenedUpdate();
  const formOpen = showForm || showQuickAdd || showTransferForm || showQuickActions || showImport;
  const openedUpdate = formOpen ? null : update;
  useEffect(() => {
    if (openedUpdate) setView('dashboard');
  }, [openedUpdate]);

  // The same goes for text sent from an email or message. The import sheet
  // itself does not count: new text replaces what it was showing.
  const { text: sharedText, clearText } = useSharedText();
  const otherFormOpen = showForm || showQuickAdd || showTransferForm || showQuickActions;
  useEffect(() => {
    if (!sharedText || otherFormOpen || loading || onboardedAt === undefined || showingOnboarding) return;
    if (isLocked) {
      // Sheets cover the lock screen, so get ours out of the way to unlock.
      setShowImport(false);
      return;
    }
    setImportText(sharedText);
    setShowImport(true);
    clearText();
  }, [sharedText, otherFormOpen, loading, onboardedAt, showingOnboarding, isLocked]);

  const openQuickAdd = (type: TxType) => {
    setSavedId(null);
    setBillNotice(null);
    setQuickAddType(type);
    setShowQuickAdd(true);
  };

  const openTransactionForm = (transaction: Transaction | null, draft: EntryDraft | null = null) => {
    setShowQuickAdd(false);
    setSavedId(null);
    setEditingTransaction(transaction);
    setEntryDraft(draft);
    setShowForm(true);
  };

  const openTransferForm = (pairId: string | null = null) => {
    setShowQuickAdd(false);
    setSavedId(null);
    setEditingTransaction(null);
    setEditingTransferPairId(pairId);
    setShowTransferForm(true);
  };

  const savedEntry = savedId ? transactions.find((t) => t.id === savedId) : undefined;

  if (loading || onboardedAt === undefined) {
    return (
      <SafeAreaView style={styles.loaderRoot}>
        <ActivityIndicator color={colors.rust} />
      </SafeAreaView>
    );
  }

  if (showingOnboarding) {
    return (
      <OnboardingProvider replay={replayOnboarding}>
        <SafeAreaView style={styles.root}>
          <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
          <OnboardingScreen onComplete={completeOnboarding} />
        </SafeAreaView>
      </OnboardingProvider>
    );
  }

  return (
    <OnboardingProvider replay={replayOnboarding}>
    <SafeAreaView
      style={styles.root}
      // The bottom bar fills the space behind the system gesture area itself.
      edges={bottomNav ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}
    >
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.page}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Header
          view={view}
          setView={setView}
          onOpenSearch={() => setShowQuickActions(true)}
        />
        
        <View key={view} style={{ flex: 1 }}>
          {view === 'dashboard' && (
            <DashboardScreen
              onOpenBills={() => setView('bills')}
              onAddIncome={() => openQuickAdd('income')}
              openedUpdate={openedUpdate}
              onUpdateHandled={clearUpdate}
              onEditTransaction={(transaction) => {
                if (transaction.transferPairId) {
                  openTransferForm(transaction.transferPairId);
                  return;
                }
                openTransactionForm(transaction);
              }}
            />
          )}
          {view === 'bills' &&
            (look === 'classic' ? (
              <ClassicBillsScreen />
            ) : (
              <BillsScreen
                onNotice={(notice) => {
                  setSavedId(null);
                  setBillNotice(notice);
                }}
              />
            ))}
          {(view === 'reports' || view === 'projections') && (
            <>
              {look === 'modern' ? <ReportsSwitch view={view} setView={setView} /> : null}
              {view === 'reports' ? <ReportsScreen /> : <ProjectionsScreen />}
            </>
          )}
          {view === 'settings' && <SettingsScreen />}
        </View>
      </ScrollView>

      {floatingAdd && view !== 'settings' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add money spent or received"
          onPress={() => openQuickAdd('expense')}
          style={({ pressed }) => [styles.fab, bottomNav && { bottom: 20 }, pressed && { opacity: 0.85 }]}
        >
          <Plus size={28} color="#fff" strokeWidth={2} />
        </Pressable>
      )}
      {savedEntry && (
        <SavedToast
          transaction={savedEntry}
          bottom={toastBottom}
          onEdit={() => openTransactionForm(savedEntry)}
          onDone={() => setSavedId(null)}
        />
      )}
      {billNotice && !savedEntry && (
        <BillToast notice={billNotice} bottom={toastBottom} onDone={() => setBillNotice(null)} />
      )}
      </View>

      {bottomNav && <BottomNav view={view} setView={setView} onAdd={() => openQuickAdd('expense')} />}

      <QuickAddSheet
        visible={showQuickAdd}
        initialType={quickAddType}
        onClose={() => setShowQuickAdd(false)}
        onSaved={(id) => {
          setShowQuickAdd(false);
          setSavedId(id);
        }}
        onOpenForm={(draft) => openTransactionForm(null, draft)}
        onTransfer={() => openTransferForm(null)}
        onImport={() => {
          setShowQuickAdd(false);
          setImportText(null);
          setShowImport(true);
        }}
      />

      <SheetModal
        visible={showForm}
        onRequestClose={() => {
          setEditingTransaction(null);
          setShowForm(false);
        }}
      >
        {showForm && (
          <TransactionForm
            transaction={editingTransaction}
            draft={entryDraft}
            onClose={() => {
              setEditingTransaction(null);
              setEntryDraft(null);
              setShowForm(false);
            }}
          />
        )}
      </SheetModal>

      <QuickActionsSheet
        visible={showQuickActions}
        onClose={() => setShowQuickActions(false)}
        onOpenAddExpense={() => openQuickAdd('expense')}
        onOpenAddIncome={() => openQuickAdd('income')}
        onOpenTransfer={() => openTransferForm(null)}
        onNavigate={(target) => setView(target)}
        onSelectTransaction={(t) => {
          if (t.transferPairId) openTransferForm(t.transferPairId);
          else openTransactionForm(t);
        }}
      />

      <ImportPaymentsSheet
        visible={showImport}
        sharedText={importText}
        onClose={() => setShowImport(false)}
      />

      <TransferForm
        visible={showTransferForm}
        mode={editingTransferPairId ? 'edit' : 'add'}
        pairId={editingTransferPairId}
        onClose={() => {
          setEditingTransferPairId(null);
          setShowTransferForm(false);
        }}
      />

      {isLocked && <LockScreen />}
    </SafeAreaView>
    </OnboardingProvider>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.paper },
    page: { flex: 1 },
    loaderRoot: {
      flex: 1,
      backgroundColor: colors.paper,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
    },
    scroll: { paddingHorizontal: 24, paddingBottom: 120 },
    fab: {
      position: 'absolute',
      right: 24,
      bottom: 32,
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: colors.rust,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.rust,
      shadowOpacity: 0.4,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
  });

import { LockProvider, useLock } from './context/LockContext';

export default function BudgetApp() {
  const [generation, setGeneration] = useState(0);
  const reload = useCallback(() => setGeneration((n) => n + 1), []);
  const [fontsLoaded] = useFonts({
    Fraunces_300Light,
    Fraunces_400Regular,
    Fraunces_400Regular_Italic,
    Fraunces_500Medium,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Jost_300Light,
    Jost_400Regular,
    Jost_400Regular_Italic,
    Jost_500Medium,
    Jost_600SemiBold,
    PlayfairDisplay_400Regular,
    PlayfairDisplay_400Regular_Italic,
    PlayfairDisplay_500Medium,
    DMSerifDisplay_400Regular,
    DMSerifDisplay_400Regular_Italic,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
  });

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <ReloadContext.Provider value={reload}>
        <ThemeProvider key={generation}>
          <BudgetProvider>
            <LockProvider>
              <Layout />
            </LockProvider>
          </BudgetProvider>
        </ThemeProvider>
      </ReloadContext.Provider>
    </SafeAreaProvider>
  );
}
